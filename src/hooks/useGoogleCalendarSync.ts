import { useCallback, useEffect, useState } from 'react';
import {
  CalendarSyncPlan,
  planBidirectionalCalendarSync,
} from '../core/googleCalendarSync';
import {
  connectGoogleCalendarAccess,
  getGoogleCalendarAccessToken,
  subscribeGoogleCalendarToken,
} from '../lib/firebaseAuth';
import {
  createGoogleCalendarEvent,
  fetchGoogleCalendarEvents,
  GoogleCalendarApiError,
  updateGoogleCalendarEvent,
} from '../lib/googleCalendarApi';
import { OsCalendarEvent } from '../types/os';

export interface PendingSyncPreview {
  accessToken: string;
  plan: CalendarSyncPlan;
  summaryLines: string[];
}

interface UseGoogleCalendarSyncOptions {
  isCloudUser: boolean;
  events: OsCalendarEvent[];
  onCreateEvent: (input: Omit<OsCalendarEvent, 'id' | 'ownerId'>) => Promise<boolean>;
  onUpdateEvent: (next: OsCalendarEvent) => Promise<boolean>;
  onDeleteEvent: (id: string) => Promise<boolean>;
  onToast: (msg: string, tone?: 'neutral' | 'positive' | 'danger') => void;
}

export function useGoogleCalendarSync({
  isCloudUser,
  events,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  onToast,
}: UseGoogleCalendarSyncOptions) {
  const [hasToken, setHasToken] = useState<boolean>(() => Boolean(getGoogleCalendarAccessToken()));
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [pendingPreview, setPendingPreview] = useState<PendingSyncPreview | null>(null);

  useEffect(() => {
    return subscribeGoogleCalendarToken(() => {
      const tokenPresent = Boolean(getGoogleCalendarAccessToken());
      setHasToken(tokenPresent);
      if (tokenPresent) setNeedsReconnect(false);
    });
  }, []);

  const connectGoogleCalendar = useCallback(async (): Promise<string | null> => {
    if (!isCloudUser) {
      onToast('Sign in with Google first to connect two-way calendar sync.', 'neutral');
      return null;
    }
    try {
      const token = await connectGoogleCalendarAccess();
      setNeedsReconnect(false);
      return token;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not authorize Google Calendar access.';
      onToast(message, 'danger');
      return null;
    }
  }, [isCloudUser, onToast]);

  const startSyncPreview = useCallback(async () => {
    if (!isCloudUser) {
      onToast('Sign in with Google first to run live two-way calendar sync.', 'neutral');
      return;
    }
    if (syncing) return;
    setSyncing(true);
    try {
      let token = getGoogleCalendarAccessToken();
      if (!token) {
        token = await connectGoogleCalendarAccess();
      }
      const remoteEvents = await fetchGoogleCalendarEvents(token);
      const plan = planBidirectionalCalendarSync(events, remoteEvents);

      const summaryLines: string[] = [];
      if (plan.toCreateLocal.length > 0) {
        summaryLines.push(
          `Import ${plan.toCreateLocal.length} event${plan.toCreateLocal.length === 1 ? '' : 's'} from Google Calendar`
        );
      }
      if (plan.toUpdateLocal.length > 0) {
        summaryLines.push(
          `Update ${plan.toUpdateLocal.length} local event${plan.toUpdateLocal.length === 1 ? '' : 's'} from Google`
        );
      }
      if (plan.toDeleteLocalIds.length > 0) {
        summaryLines.push(
          `Remove ${plan.toDeleteLocalIds.length} cancelled Google event${plan.toDeleteLocalIds.length === 1 ? '' : 's'}`
        );
      }
      if (plan.toCreateRemote.length > 0) {
        summaryLines.push(
          `Create ${plan.toCreateRemote.length} FORMA event${plan.toCreateRemote.length === 1 ? '' : 's'} on Google Calendar`
        );
      }
      if (plan.toUpdateRemote.length > 0) {
        summaryLines.push(
          `Update ${plan.toUpdateRemote.length} event${plan.toUpdateRemote.length === 1 ? '' : 's'} on Google Calendar`
        );
      }

      if (summaryLines.length === 0) {
        setLastSyncAt(
          new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(new Date())
        );
        onToast('FORMA and Google Calendar are already in sync.', 'positive');
        return;
      }

      // Require explicit user confirmation whenever local or remote records will change.
      setPendingPreview({
        accessToken: token,
        plan,
        summaryLines,
      });
    } catch (err) {
      if (err instanceof GoogleCalendarApiError && err.code === 'auth_expired') {
        setNeedsReconnect(true);
      }
      const message = err instanceof Error ? err.message : 'Google Calendar sync failed.';
      onToast(message, 'danger');
    } finally {
      setSyncing(false);
    }
  }, [isCloudUser, syncing, events, onToast]);

  const cancelPendingSync = useCallback(() => {
    if (!syncing) setPendingPreview(null);
  }, [syncing]);

  const confirmAndExecuteSync = useCallback(async () => {
    if (!pendingPreview || syncing) return;
    setSyncing(true);
    const { accessToken, plan } = pendingPreview;
    try {
      let applied = 0;

      for (const localInput of plan.toCreateLocal) {
        const ok = await onCreateEvent(localInput);
        if (ok) applied += 1;
      }

      for (const updatedLocal of plan.toUpdateLocal) {
        const ok = await onUpdateEvent(updatedLocal);
        if (ok) applied += 1;
      }

      for (const delId of plan.toDeleteLocalIds) {
        const ok = await onDeleteEvent(delId);
        if (ok) applied += 1;
      }

      for (const localEvt of plan.toCreateRemote) {
        const created = await createGoogleCalendarEvent(accessToken, localEvt);
        if (created?.id) {
          await onUpdateEvent({
            ...localEvt,
            googleEventId: created.id.slice(0, 160),
            syncSource: localEvt.syncSource || 'forma',
            ...(created.updated ? { googleUpdatedAt: created.updated.slice(0, 48) } : {}),
          });
          applied += 1;
        }
      }

      for (const { googleEventId, local } of plan.toUpdateRemote) {
        const updated = await updateGoogleCalendarEvent(accessToken, googleEventId, local);
        if (updated?.updated) {
          await onUpdateEvent({
            ...local,
            googleUpdatedAt: updated.updated.slice(0, 48),
          });
        }
        applied += 1;
      }

      setPendingPreview(null);
      setLastSyncAt(
        new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(new Date())
      );
      onToast(
        `Two-way Google Calendar sync complete (${applied} update${applied === 1 ? '' : 's'}).`,
        'positive'
      );
    } catch (err) {
      if (err instanceof GoogleCalendarApiError && err.code === 'auth_expired') {
        setNeedsReconnect(true);
        setPendingPreview(null);
      }
      const message = err instanceof Error ? err.message : 'Google Calendar sync interrupted.';
      onToast(message, 'danger');
    } finally {
      setSyncing(false);
    }
  }, [pendingPreview, syncing, onCreateEvent, onUpdateEvent, onDeleteEvent, onToast]);

  return {
    googleConnected: hasToken && isCloudUser,
    googleNeedsReconnect: needsReconnect,
    syncingGoogle: syncing,
    lastGoogleSyncAt: lastSyncAt,
    pendingSyncPreview: pendingPreview,
    connectGoogleCalendar,
    startSyncPreview,
    confirmAndExecuteSync,
    cancelPendingSync,
  };
}
