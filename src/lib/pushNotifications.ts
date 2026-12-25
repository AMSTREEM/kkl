import { getCurrentAuthUser } from './firebaseAuth';
import { readStoredEntitlementToken } from './billingClient';

export interface BackgroundPushState {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  endpoint: string | null;
  vapidPublicKey: string | null;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

function waitForSwReady(timeoutMs = 1500): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  return Promise.race([
    navigator.serviceWorker.ready.catch(() => null),
    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs)),
  ]);
}

export function isBackgroundPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function fetchVapidPublicKey(): Promise<{
  publicKey: string | null;
  persistent: boolean;
}> {
  try {
    const res = await fetch('/api/push/vapid-public-key', { method: 'GET' });
    if (!res.ok) return { publicKey: null, persistent: false };
    const data = (await res.json()) as { publicKey?: string; persistent?: boolean };
    return {
      publicKey: typeof data.publicKey === 'string' ? data.publicKey : null,
      persistent: Boolean(data.persistent),
    };
  } catch {
    return { publicKey: null, persistent: false };
  }
}

export async function readBackgroundPushState(): Promise<BackgroundPushState> {
  const supported = isBackgroundPushSupported();
  const permission: NotificationPermission | 'unsupported' =
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  if (!supported) {
    return { supported: false, permission, subscribed: false, endpoint: null, vapidPublicKey: null };
  }
  try {
    const reg = await waitForSwReady(1500);
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    const { publicKey } = await fetchVapidPublicKey();
    return {
      supported: true,
      permission,
      subscribed: Boolean(sub),
      endpoint: sub?.endpoint || null,
      vapidPublicKey: publicKey,
    };
  } catch {
    return { supported: true, permission, subscribed: false, endpoint: null, vapidPublicKey: null };
  }
}

export async function subscribeBackgroundPush(params: {
  timeHHMM: string;
  timeZone: string;
  enabled: boolean;
}): Promise<BackgroundPushState> {
  if (!isBackgroundPushSupported()) {
    throw new Error('Background web push is not supported in this browser.');
  }
  const user = getCurrentAuthUser();
  if (!user) {
    throw new Error('Sign in with Google first to enable background push notifications.');
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    throw new Error('Notification permission was declined in your browser.');
  }

  const reg = await waitForSwReady(3500);
  if (!reg) {
    throw new Error(
      'Background service worker activates in the installed production app (preview dev mode uses in-app reminders).'
    );
  }
  const { publicKey } = await fetchVapidPublicKey();
  if (!publicKey) {
    throw new Error('Push notification keys are temporarily unavailable.');
  }

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const idToken = await user.getIdToken();
  const entToken = readStoredEntitlementToken(user.uid);
  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...(entToken ? { 'x-forma-entitlement': entToken } : {}),
    },
    body: JSON.stringify({
      subscription: sub.toJSON(),
      timeHHMM: params.timeHHMM,
      timeZone: params.timeZone,
      enabled: params.enabled,
    }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Could not register push subscription on server.');
  }

  return {
    supported: true,
    permission,
    subscribed: true,
    endpoint: sub.endpoint,
    vapidPublicKey: publicKey,
  };
}

export async function updateBackgroundPushSchedule(params: {
  timeHHMM: string;
  timeZone: string;
  enabled: boolean;
}): Promise<boolean> {
  if (!isBackgroundPushSupported()) return false;
  const user = getCurrentAuthUser();
  if (!user) return false;
  try {
    const reg = await waitForSwReady(1500);
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (!sub) return false;
    const idToken = await user.getIdToken();
    const entToken = readStoredEntitlementToken(user.uid);
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
        ...(entToken ? { 'x-forma-entitlement': entToken } : {}),
      },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        timeHHMM: params.timeHHMM,
        timeZone: params.timeZone,
        enabled: params.enabled,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function unsubscribeBackgroundPush(): Promise<void> {
  if (!isBackgroundPushSupported()) return;
  const reg = await waitForSwReady(1500);
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  const endpoint = sub?.endpoint || '';
  if (sub) {
    await sub.unsubscribe();
  }
  const user = getCurrentAuthUser();
  if (user && endpoint) {
    const idToken = await user.getIdToken();
    await fetch('/api/push/unsubscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ endpoint }),
    }).catch(() => {});
  }
}

export async function sendBackgroundPushTest(endpoint?: string | null): Promise<{
  sentCount: number;
  message: string;
}> {
  const user = getCurrentAuthUser();
  if (!user) {
    throw new Error('Sign in with Google first to send a background push notification.');
  }
  const idToken = await user.getIdToken();
  const entToken = readStoredEntitlementToken(user.uid);
  const res = await fetch('/api/push/test', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...(entToken ? { 'x-forma-entitlement': entToken } : {}),
    },
    body: JSON.stringify({ endpoint: endpoint || undefined }),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    sentCount?: number;
    message?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(payload.error || 'Could not send background push test.');
  }
  return {
    sentCount: typeof payload.sentCount === 'number' ? payload.sentCount : 0,
    message: payload.message || 'Test push notification dispatched.',
  };
}
