import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import Stripe from 'stripe';
import * as webpush from 'web-push';
import {
  computeFoundingCohortSnapshot,
  type FoundingCohortSnapshot,
} from './src/core/billingPlans';

const PORT = Number(process.env.PORT) || 3000;
const MODEL = 'gemini-helium';
const DEFAULT_FIRESTORE_DATABASE_ID = 'ai-studio-2257517d-b120-4245-9c1f-3300ac8a3fd5';

function loadFirebaseAppletConfig(): { projectId: string; databaseId: string } {
  const envProject = process.env.FIREBASE_PROJECT_ID?.trim() || process.env.GOOGLE_CLOUD_PROJECT?.trim() || '';
  const envDb = process.env.FIRESTORE_DATABASE_ID?.trim() || '';
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: unknown; firestoreDatabaseId?: unknown };
    return {
      projectId: envProject || (typeof parsed.projectId === 'string' ? parsed.projectId.trim() : ''),
      databaseId:
        envDb ||
        (typeof parsed.firestoreDatabaseId === 'string' && parsed.firestoreDatabaseId.trim()
          ? parsed.firestoreDatabaseId.trim()
          : DEFAULT_FIRESTORE_DATABASE_ID),
    };
  } catch {
    return {
      projectId: envProject,
      databaseId: envDb || DEFAULT_FIRESTORE_DATABASE_ID,
    };
  }
}

const FIREBASE_CONFIG = loadFirebaseAppletConfig();
const FIREBASE_PROJECT_ID = FIREBASE_CONFIG.projectId;
const adminApp = FIREBASE_PROJECT_ID
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: FIREBASE_PROJECT_ID })
  : null;

let adminDb: Firestore | null = null;
if (adminApp) {
  try {
    adminDb = getFirestore(adminApp, FIREBASE_CONFIG.databaseId);
  } catch {
    adminDb = null;
  }
}

const AI_RATE_WINDOW_MS = 10 * 60 * 1000;
const AI_RATE_LIMIT_PER_UID = 30;
const AI_RATE_LIMIT_PER_IP = 60;
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(key: string, maxRequests: number): boolean {
  const now = Date.now();
  const cutoff = now - AI_RATE_WINDOW_MS;
  const existing = rateBuckets.get(key) ?? [];
  const active = existing.filter((ts) => ts > cutoff);
  if (active.length >= maxRequests) {
    rateBuckets.set(key, active);
    return false;
  }
  active.push(now);
  rateBuckets.set(key, active);
  // Bound map size in long-lived containers.
  if (rateBuckets.size > 5000) {
    for (const [bucketKey, timestamps] of rateBuckets.entries()) {
      const stillActive = timestamps.filter((ts) => ts > cutoff);
      if (stillActive.length === 0) rateBuckets.delete(bucketKey);
      else rateBuckets.set(bucketKey, stillActive);
    }
  }
  return true;
}

interface AuthenticatedRequest extends express.Request {
  verifiedUid?: string;
  authTimeSec?: number;
}

function logAiAudit(route: string, uid: string | undefined, status: number, startedAt: number, actionCount?: number): void {
  const entry: Record<string, unknown> = {
    event: 'forma_ai_request',
    route,
    uidPrefix: uid ? uid.slice(0, 6) : 'anon',
    status,
    durationMs: Date.now() - startedAt,
  };
  if (typeof actionCount === 'number') entry.actionCount = actionCount;
  console.info(JSON.stringify(entry));
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const startedAt = Date.now();
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string' || !header.startsWith('Bearer ')) {
    logAiAudit(req.path, undefined, 401, startedAt);
    res.status(401).json({
      error: 'Sign in with Google to use live FORMA AI.',
      code: 'auth_required',
    });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token || token.length > 8192 || !adminApp) {
    logAiAudit(req.path, undefined, adminApp ? 401 : 503, startedAt);
    res.status(adminApp ? 401 : 503).json({
      error: adminApp
        ? 'Your sign-in session needs to be refreshed. Please sign in again.'
        : 'AI sign-in verification is temporarily unavailable.',
      code: adminApp ? 'auth_required' : 'unavailable',
    });
    return;
  }
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    if (!decoded?.uid) {
      logAiAudit(req.path, undefined, 401, startedAt);
      res.status(401).json({
        error: 'Sign in with Google to use live FORMA AI.',
        code: 'auth_required',
      });
      return;
    }
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (
      !checkRateLimit(`uid:${decoded.uid}`, AI_RATE_LIMIT_PER_UID) ||
      !checkRateLimit(`ip:${clientIp}`, AI_RATE_LIMIT_PER_IP)
    ) {
      logAiAudit(req.path, decoded.uid, 429, startedAt);
      res.status(429).json({
        error: 'You have sent several requests quickly. Please pause a moment and try again.',
        code: 'rate_limited',
      });
      return;
    }
    req.verifiedUid = decoded.uid;
    req.authTimeSec = typeof decoded.auth_time === 'number' ? decoded.auth_time : undefined;
    next();
  } catch {
    logAiAudit(req.path, undefined, 401, startedAt);
    res.status(401).json({
      error: 'Your sign-in session has expired. Please sign in again to continue.',
      code: 'auth_required',
    });
  }
}

const ALLOWED_DESTINATIONS = [
  'overview',
  'organise',
  'knowledge',
  'create',
  'growth',
] as const;

const ALLOWED_CAPABILITIES = [
  'habits',
  'health',
  'contacts',
  'academics',
  'agency',
  'finance',
] as const;

const ALLOWED_OVERVIEW_SECTIONS = [
  'today',
  'focus',
  'priorities',
  'upcoming',
  'habits',
  'projects',
  'lifeBalance',
  'scratchpad',
] as const;

const ALLOWED_VIEWS = [
  'command',
  'tasks',
  'projects',
  'calendar',
  'agency',
  'finance',
  'vault',
  'inbox',
  'contacts',
  'student',
  'create',
  'habits',
  'health',
  'reset',
  'settings',
] as const;

const ALLOWED_ACTION_TYPES = [
  'create_task',
  'complete_task',
  'update_task',
  'delete_task',
  'create_event',
  'create_inbox',
  'create_note',
  'update_note',
  'delete_note',
  'create_draft',
  'create_project',
  'update_project_status',
  'create_habit',
  'toggle_habit_today',
  'delete_habit',
  'create_course',
  'create_client',
  'create_finance_entry',
  'update_environment',
  'navigate',
] as const;

const ALLOWED_ENGINES = [
  'personal',
  'orchestration',
  'adaptive_planning',
  'project_execution',
  'reflection',
  'business_growth',
  'consistency',
  'knowledge',
] as const;

type DestinationId = (typeof ALLOWED_DESTINATIONS)[number];
type CapabilityId = (typeof ALLOWED_CAPABILITIES)[number];
type IntelligenceEngineId = (typeof ALLOWED_ENGINES)[number];

const PRO_ONLY_ENGINES = new Set<IntelligenceEngineId>([
  'orchestration',
  'adaptive_planning',
  'project_execution',
  'reflection',
  'business_growth',
  'consistency',
  'knowledge',
]);

const ENGINE_INSTRUCTIONS: Record<IntelligenceEngineId, string> = {
  personal:
    'ACTIVE ENGINE: Personal Intelligence (Core Assistant). Tailor calm, realistic guidance to the user’s occupation, peak energy window, and active workspace snapshot. Suggest concrete, low-friction steps.',
  orchestration:
    'ACTIVE ENGINE: Daily & Life Orchestration Engine. Build a balanced daily execution plan that aligns work priorities, calendar blocks, gym/habit rhythms, and energy capacity without overloading today.',
  adaptive_planning:
    'ACTIVE ENGINE: Adaptive Planning Engine. Reschedule overdue or slipping tasks, protect deep-work blocks, trim scope realistically, and propose clean update_task / create_event adjustments for shifting weeks.',
  project_execution:
    'ACTIVE ENGINE: Project & Goal Execution Engine. Break stalled or ambiguous goals and business projects into ordered, concrete actionSteps and scheduled next tasks with realistic dates.',
  reflection:
    'ACTIVE ENGINE: Performance & Reflection Engine. Synthesize patterns from completed work, unfinished tasks, habit consistency, and energy to highlight what worked, what slipped without guilt, and next week’s single lever.',
  business_growth:
    'ACTIVE ENGINE: Business & Income Growth Engine. Focus on revenue pipeline, client follow-ups, retainers, deliverables, and high-leverage client actions inside Agency CRM and Work.',
  consistency:
    'ACTIVE ENGINE: Consistency & Energy Engine. Diagnose habit friction, gym adherence, sleep/energy strain, and recommend tiny, sustainable anchors or a Light Day recovery without streak shaming.',
  knowledge:
    'ACTIVE ENGINE: Knowledge & Execution Bridge. Triage Inbox items, synthesize scattered notes into structured Vault notes or Create Studio drafts, and convert key takeaways into concrete tasks.',
};

const CONSEQUENTIAL_ACTIONS = new Set<string>([
  'delete_task',
  'delete_note',
  'delete_habit',
  'create_finance_entry',
  'update_environment',
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error('FORMA AI is temporarily unavailable right now.');
    (err as Error & { status?: number }).status = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function filterAllowed<T extends string>(raw: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set<string>(allowed);
  const out: T[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && set.has(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item as T);
    }
  }
  return out;
}

function extractGeminiError(err: unknown): { status: number; code: string; message: string } {
  const anyErr = err as { status?: number; message?: string } | null;
  const rawMsg = typeof anyErr?.message === 'string' ? anyErr.message : '';
  if (anyErr?.status === 503) {
    return {
      status: 503,
      code: 'unavailable',
      message: 'FORMA AI is temporarily unavailable. You can keep using your workspace normally.',
    };
  }
  if (rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('403') || rawMsg.includes('API_KEY_INVALID')) {
    return {
      status: 503,
      code: 'unavailable',
      message: 'FORMA AI is temporarily unavailable right now. Please try again later.',
    };
  }
  if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
    return {
      status: 429,
      code: 'rate_limited',
      message: 'AI capacity is momentarily busy. Please pause a moment and try again.',
    };
  }
  return {
    status: 502,
    code: 'unavailable',
    message: 'FORMA AI could not complete that request right now. Please try again.',
  };
}

function safeJsonParse<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw.trim()) as T;
  } catch {
    return null;
  }
}

function actionDestination(type: string, view?: string): DestinationId {
  switch (type) {
    case 'create_task':
    case 'complete_task':
    case 'update_task':
    case 'delete_task':
    case 'create_event':
    case 'create_project':
    case 'update_project_status':
    case 'create_client':
    case 'create_finance_entry':
      return 'organise';
    case 'create_inbox':
    case 'create_note':
    case 'update_note':
    case 'delete_note':
    case 'create_course':
      return 'knowledge';
    case 'create_draft':
      return 'create';
    case 'create_habit':
    case 'toggle_habit_today':
    case 'delete_habit':
      return 'growth';
    case 'update_environment':
      return 'overview';
    case 'navigate':
      if (['tasks', 'projects', 'calendar', 'agency', 'finance'].includes(String(view))) return 'organise';
      if (['vault', 'inbox', 'contacts', 'student'].includes(String(view))) return 'knowledge';
      if (view === 'create') return 'create';
      if (['habits', 'health', 'reset'].includes(String(view))) return 'growth';
      return 'overview';
    default:
      return 'overview';
  }
}

function isSafeDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function isSafeTime(val: unknown): val is string {
  return typeof val === 'string' && /^\d{2}:\d{2}$/.test(val.trim());
}

function formatTranscript(rawMessages: unknown): Array<{ role: 'user' | 'assistant'; content: string }> {
  if (!Array.isArray(rawMessages)) return [];
  return rawMessages
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
    .slice(-14)
    .map((m) => ({
      role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
      content: clampString(m.content, 800),
    }))
    .filter((m) => m.content.length > 0);
}

function resolveAppBaseUrl(req: express.Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    try {
      const u = new URL(configured);
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        return u.origin;
      }
    } catch {
      // Fall back to request host
    }
  }
  const rawProto = req.headers['x-forwarded-proto'];
  const proto =
    typeof rawProto === 'string' && (rawProto.startsWith('https') || rawProto.startsWith('http'))
      ? rawProto.split(',')[0].trim()
      : req.protocol || 'http';
  const host = (typeof req.headers['x-forwarded-host'] === 'string'
    ? req.headers['x-forwarded-host'].split(',')[0].trim()
    : req.get('host')) || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

// ---------------------------------------------------------
// Web Push (VAPID) Configuration & Morning Dispatcher
// ---------------------------------------------------------
interface StoredPushSub {
  subscription: webpush.PushSubscription;
  timeHHMM: string;
  timeZone: string;
  enabled: boolean;
  lastSentLocalDate?: string;
}

const pushSubscriptionsByUid = new Map<string, StoredPushSub[]>();

function isSafeWebPushEndpoint(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1024) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.startsWith('169.254.')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function normalizeTimeZone(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return 'UTC';
  const candidate = raw.trim().slice(0, 64);
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return 'UTC';
  }
}

function getLocalClockForZone(timeZone: string, now = new Date()): { dateIso: string; hhmm: string } {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = fmt.formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
    const hh = get('hour') === '24' ? '00' : get('hour');
    return {
      dateIso: `${get('year')}-${get('month')}-${get('day')}`,
      hhmm: `${hh}:${get('minute')}`,
    };
  } catch {
    return {
      dateIso: now.toISOString().slice(0, 10),
      hhmm: `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`,
    };
  }
}

const envVapidPub = process.env.VAPID_PUBLIC_KEY?.trim() || '';
const envVapidPriv = process.env.VAPID_PRIVATE_KEY?.trim() || '';
const envVapidSub = process.env.VAPID_SUBJECT?.trim() || 'mailto:hello@forma.amstreem.com';
const vapidPersistent = Boolean(envVapidPub && envVapidPriv);
let activeVapidPublicKey = envVapidPub;
let webPushReady = false;

try {
  const keys = vapidPersistent
    ? { publicKey: envVapidPub, privateKey: envVapidPriv }
    : webpush.generateVAPIDKeys();
  webpush.setVapidDetails(envVapidSub, keys.publicKey, keys.privateKey);
  activeVapidPublicKey = keys.publicKey;
  webPushReady = true;
} catch {
  webPushReady = false;
}

// ---------------------------------------------------------
// Stripe Billing & HMAC Pro Entitlement Verification
// ---------------------------------------------------------
type BillingStatusCode = 'free' | 'active' | 'trialing' | 'past_due' | 'canceled';
type BillingPlanTier = 'free' | 'pro' | 'operator';
type BillingPaymentRail = 'stripe' | 'paystack' | 'flutterwave';

interface StoredEntitlement {
  isPro: boolean;
  planTier: BillingPlanTier;
  planInterval: 'monthly' | 'yearly' | null;
  status: BillingStatusCode;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd?: boolean;
  canceledAt?: string | null;
  stripeCustomerId?: string;
  paymentRail?: BillingPaymentRail;
}

const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
const stripeMonthlyPriceId = process.env.STRIPE_PRICE_MONTHLY_ID?.trim() || '';
const stripeYearlyPriceId = process.env.STRIPE_PRICE_YEARLY_ID?.trim() || '';
const stripeOperatorMonthlyPriceId = process.env.STRIPE_OPERATOR_PRICE_MONTHLY_ID?.trim() || '';
const stripeOperatorYearlyPriceId = process.env.STRIPE_OPERATOR_PRICE_YEARLY_ID?.trim() || '';
const paystackSecretKey = process.env.PAYSTACK_SECRET_KEY?.trim() || '';
const flutterwaveSecretKey = process.env.FLUTTERWAVE_SECRET_KEY?.trim() || '';

const stripeClient = stripeSecretKey
  ? new Stripe(stripeSecretKey, { apiVersion: '2025-02-24.acacia' as Stripe.LatestApiVersion })
  : null;

const ENTITLEMENT_SECRET =
  process.env.FORMA_ENTITLEMENT_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const entitlementsByUid = new Map<string, StoredEntitlement>();
const stripeCustomerByUid = new Map<string, string>();
const uidByStripeCustomer = new Map<string, string>();
const PRO_TRIAL_DAYS = 7;
const FREE_MONTHLY_AI_LIMIT = 12;
const PRO_MONTHLY_AI_LIMIT = 250;
const OPERATOR_MONTHLY_AI_LIMIT = 1000;
const AI_CACHE_TTL_MS = 3 * 60 * 1000;
const accountCreationIsoByUid = new Map<string, string>();
const firstSeenIsoByUid = new Map<string, string>();
const aiUsageByUidMonth = new Map<string, number>();
let firestoreAdminAvailable = Boolean(adminDb);

const ENV_COHORT_BATCH_LABEL =
  process.env.FORMA_COHORT_BATCH_LABEL?.trim() || 'Founding Cohort #1';
const ENV_COHORT_MAX_SEATS = (() => {
  const parsed = Number(process.env.FORMA_COHORT_MAX_SEATS);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 250;
})();
const ENV_COHORT_CLAIMED_SEATS = (() => {
  const parsed = Number(process.env.FORMA_COHORT_CLAIMED_SEATS);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
})();
const ENV_COHORT_DEADLINE_ISO =
  process.env.FORMA_COHORT_DEADLINE_ISO === ''
    ? null
    : process.env.FORMA_COHORT_DEADLINE_ISO?.trim() || undefined;

let memCohortClaimedSeats = ENV_COHORT_CLAIMED_SEATS;
const memCohortCountedKeys = new Set<string>();

async function loadCohortSnapshot(): Promise<FoundingCohortSnapshot> {
  if (adminDb && firestoreAdminAvailable) {
    try {
      const snap = await adminDb.collection('_formaServerConfig').doc('foundingCohort').get();
      if (snap.exists) {
        const data = snap.data() as Record<string, unknown> | undefined;
        const storedClaimed =
          typeof data?.claimedSeats === 'number' && Number.isFinite(data.claimedSeats)
            ? Math.max(ENV_COHORT_CLAIMED_SEATS, Math.floor(data.claimedSeats))
            : ENV_COHORT_CLAIMED_SEATS;
        memCohortClaimedSeats = Math.max(memCohortClaimedSeats, storedClaimed);
        return computeFoundingCohortSnapshot({
          batchLabel:
            typeof data?.batchLabel === 'string' && data.batchLabel.trim()
              ? data.batchLabel
              : ENV_COHORT_BATCH_LABEL,
          maxSeats:
            typeof data?.maxSeats === 'number' && Number.isFinite(data.maxSeats)
              ? data.maxSeats
              : ENV_COHORT_MAX_SEATS,
          claimedSeats: memCohortClaimedSeats,
          deadlineIso:
            typeof data?.deadlineIso === 'string'
              ? data.deadlineIso
              : ENV_COHORT_DEADLINE_ISO,
        });
      }
    } catch {
      firestoreAdminAvailable = false;
    }
  }
  return computeFoundingCohortSnapshot({
    batchLabel: ENV_COHORT_BATCH_LABEL,
    maxSeats: ENV_COHORT_MAX_SEATS,
    claimedSeats: memCohortClaimedSeats,
    deadlineIso: ENV_COHORT_DEADLINE_ISO,
  });
}

async function recordCohortSeatActivation(activationKey: string): Promise<FoundingCohortSnapshot> {
  const cleanKey = activationKey.trim();
  if (!cleanKey) {
    return loadCohortSnapshot();
  }
  if (adminDb && firestoreAdminAvailable) {
    try {
      const docRef = adminDb.collection('_formaServerConfig').doc('foundingCohort');
      const seatRef = docRef.collection('activations').doc(cleanKey);
      const nextClaimed = await adminDb.runTransaction(async (tx) => {
        const [cohortSnap, seatSnap] = await Promise.all([tx.get(docRef), tx.get(seatRef)]);
        const cohortData = cohortSnap.exists
          ? (cohortSnap.data() as Record<string, unknown> | undefined)
          : undefined;
        const currentClaimed =
          typeof cohortData?.claimedSeats === 'number' && Number.isFinite(cohortData.claimedSeats)
            ? Math.max(ENV_COHORT_CLAIMED_SEATS, Math.floor(cohortData.claimedSeats))
            : ENV_COHORT_CLAIMED_SEATS;
        if (seatSnap.exists) {
          return currentClaimed;
        }
        const maxSeats =
          typeof cohortData?.maxSeats === 'number' && Number.isFinite(cohortData.maxSeats)
            ? Math.floor(cohortData.maxSeats)
            : ENV_COHORT_MAX_SEATS;
        const updatedClaimed = Math.min(maxSeats, currentClaimed + 1);
        tx.set(seatRef, { claimedAt: new Date().toISOString() });
        tx.set(
          docRef,
          {
            batchLabel: ENV_COHORT_BATCH_LABEL,
            maxSeats,
            claimedSeats: updatedClaimed,
            ...(ENV_COHORT_DEADLINE_ISO !== undefined
              ? { deadlineIso: ENV_COHORT_DEADLINE_ISO }
              : {}),
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        return updatedClaimed;
      });
      memCohortClaimedSeats = Math.max(memCohortClaimedSeats, nextClaimed);
      memCohortCountedKeys.add(cleanKey);
      return loadCohortSnapshot();
    } catch {
      firestoreAdminAvailable = false;
    }
  }
  if (!memCohortCountedKeys.has(cleanKey)) {
    memCohortCountedKeys.add(cleanKey);
    memCohortClaimedSeats = Math.min(ENV_COHORT_MAX_SEATS, memCohortClaimedSeats + 1);
  }
  return loadCohortSnapshot();
}

async function persistServerBillingDoc(uid: string, ent: StoredEntitlement): Promise<void> {
  if (!adminDb || !firestoreAdminAvailable) return;
  try {
    await adminDb
      .collection('_formaServerBilling')
      .doc(uid)
      .set(
        {
          isPro: ent.isPro,
          planTier: ent.planTier,
          planInterval: ent.planInterval,
          status: ent.status,
          currentPeriodEnd: ent.currentPeriodEnd,
          cancelAtPeriodEnd: Boolean(ent.cancelAtPeriodEnd),
          canceledAt: ent.canceledAt || null,
          stripeCustomerId: ent.stripeCustomerId || null,
          paymentRail: ent.paymentRail || 'stripe',
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
  } catch {
    firestoreAdminAvailable = false;
  }
}

async function loadServerBillingDoc(uid: string): Promise<StoredEntitlement | null> {
  if (!adminDb || !firestoreAdminAvailable) return null;
  try {
    const snap = await adminDb.collection('_formaServerBilling').doc(uid).get();
    if (!snap.exists) return null;
    const data = snap.data() as Record<string, unknown> | undefined;
    if (!data) return null;
    const statusRaw = typeof data.status === 'string' ? data.status : 'free';
    const status: BillingStatusCode =
      statusRaw === 'active' || statusRaw === 'trialing' || statusRaw === 'past_due' || statusRaw === 'canceled'
        ? statusRaw
        : 'free';
    const isPro = Boolean(data.isPro);
    const planTier: BillingPlanTier =
      data.planTier === 'operator' ? 'operator' : data.planTier === 'pro' || isPro ? 'pro' : 'free';
    const ent: StoredEntitlement = {
      isPro,
      planTier,
      planInterval: data.planInterval === 'yearly' ? 'yearly' : data.planInterval === 'monthly' ? 'monthly' : null,
      status,
      currentPeriodEnd: typeof data.currentPeriodEnd === 'string' ? data.currentPeriodEnd : null,
      cancelAtPeriodEnd: Boolean(data.cancelAtPeriodEnd),
      canceledAt: typeof data.canceledAt === 'string' ? data.canceledAt : null,
      stripeCustomerId: typeof data.stripeCustomerId === 'string' ? data.stripeCustomerId : undefined,
      paymentRail:
        data.paymentRail === 'paystack' || data.paymentRail === 'flutterwave' ? data.paymentRail : 'stripe',
    };
    if (ent.stripeCustomerId) {
      stripeCustomerByUid.set(uid, ent.stripeCustomerId);
      uidByStripeCustomer.set(ent.stripeCustomerId, uid);
    }
    entitlementsByUid.set(uid, ent);
    return ent;
  } catch {
    firestoreAdminAvailable = false;
    return null;
  }
}

async function hydrateMonthlyUsageFromStore(uid: string, monthKey: string): Promise<number | null> {
  if (!adminDb || !firestoreAdminAvailable) return null;
  try {
    const snap = await adminDb.collection('_formaServerUsage').doc(`${uid}_${monthKey}`).get();
    if (!snap.exists) return null;
    const used = Number((snap.data() as { used?: unknown } | undefined)?.used);
    if (!Number.isFinite(used) || used < 0) return null;
    const key = `${uid}:${monthKey}`;
    const mem = aiUsageByUidMonth.get(key) ?? 0;
    const merged = Math.max(mem, Math.floor(used));
    aiUsageByUidMonth.set(key, merged);
    return merged;
  } catch {
    firestoreAdminAvailable = false;
    return null;
  }
}

async function persistMonthlyUsageToStore(uid: string, monthKey: string, used: number): Promise<void> {
  if (!adminDb || !firestoreAdminAvailable) return;
  try {
    await adminDb
      .collection('_formaServerUsage')
      .doc(`${uid}_${monthKey}`)
      .set({ uid, monthKey, used, updatedAt: new Date().toISOString() }, { merge: true });
  } catch {
    firestoreAdminAvailable = false;
  }
}

const aiResponseCache = new Map<
  string,
  {
    expiresAt: number;
    payload: {
      reply: string;
      planSummary?: string;
      actions: Record<string, unknown>[];
      engine: IntelligenceEngineId;
    };
  }
>();

const PRO_TRIAL_ENDED_ERROR =
  'Your 7-day FORMA Pro trial has ended. Your core workspace stays free forever — upgrade to Pro ($6.49/mo or $59/yr) to restore Auto-Recalibrate, Focus Shield, Calendar sync, and background push.';

interface AiQuotaUsage {
  used: number;
  limit: number;
  remaining: number;
  tier: 'free' | 'pro' | 'operator' | 'trial';
  resetsAt: string;
}

function getUtcMonthKey(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function getNextMonthResetIso(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0)).toISOString();
}

function getMonthlyUsageSnapshot(
  uid: string,
  state: { isPro: boolean; planTier?: BillingPlanTier; trialActive: boolean; hasProAccess: boolean; hasOperatorAccess?: boolean }
): AiQuotaUsage {
  const monthKey = getUtcMonthKey();
  const used = aiUsageByUidMonth.get(`${uid}:${monthKey}`) ?? 0;
  const isOperator = Boolean(state.hasOperatorAccess || (state.isPro && state.planTier === 'operator'));
  const limit = isOperator
    ? OPERATOR_MONTHLY_AI_LIMIT
    : state.hasProAccess
    ? PRO_MONTHLY_AI_LIMIT
    : FREE_MONTHLY_AI_LIMIT;
  const tier: AiQuotaUsage['tier'] = isOperator
    ? 'operator'
    : state.isPro
    ? 'pro'
    : state.trialActive
    ? 'trial'
    : 'free';
  return {
    used,
    limit,
    remaining: Math.max(0, limit - used),
    tier,
    resetsAt: getNextMonthResetIso(),
  };
}

function incrementMonthlyUsage(uid: string): void {
  const monthKey = getUtcMonthKey();
  const key = `${uid}:${monthKey}`;
  const nextVal = (aiUsageByUidMonth.get(key) ?? 0) + 1;
  aiUsageByUidMonth.set(key, nextVal);
  void persistMonthlyUsageToStore(uid, monthKey, nextVal);
  if (aiUsageByUidMonth.size > 5000) {
    const activeSuffix = `:${monthKey}`;
    for (const k of aiUsageByUidMonth.keys()) {
      if (!k.endsWith(activeSuffix)) aiUsageByUidMonth.delete(k);
    }
  }
}

function computeTrialStatus(
  creationTimeIso: string | null | undefined,
  nowMs: number = Date.now()
): { trialActive: boolean; trialDaysRemaining: number; trialEndsAt: string | null } {
  if (!creationTimeIso || typeof creationTimeIso !== 'string') {
    return { trialActive: false, trialDaysRemaining: 0, trialEndsAt: null };
  }
  const createdMs = Date.parse(creationTimeIso);
  if (!Number.isFinite(createdMs)) {
    return { trialActive: false, trialDaysRemaining: 0, trialEndsAt: null };
  }
  const endsMs = createdMs + PRO_TRIAL_DAYS * 86_400_000;
  const trialEndsAt = new Date(endsMs).toISOString();
  const remainingMs = endsMs - nowMs;
  if (remainingMs <= 0) {
    return { trialActive: false, trialDaysRemaining: 0, trialEndsAt };
  }
  const trialDaysRemaining = Math.max(
    1,
    Math.min(PRO_TRIAL_DAYS, Math.ceil(remainingMs / 86_400_000))
  );
  return {
    trialActive: true,
    trialDaysRemaining,
    trialEndsAt,
  };
}

async function resolveAccountCreationIso(uid: string, authTimeSec?: number): Promise<string> {
  const cached = accountCreationIsoByUid.get(uid);
  if (cached) return cached;
  if (adminApp) {
    try {
      const userRecord = await getAuth(adminApp).getUser(uid);
      const creationTime = userRecord.metadata?.creationTime;
      if (creationTime && Number.isFinite(Date.parse(creationTime))) {
        const normalized = new Date(Date.parse(creationTime)).toISOString();
        accountCreationIsoByUid.set(uid, normalized);
        if (accountCreationIsoByUid.size > 5000) {
          const oldest = accountCreationIsoByUid.keys().next().value;
          if (oldest) accountCreationIsoByUid.delete(oldest);
        }
        return normalized;
      }
    } catch {
      // Fall back to first-seen or auth_time if Auth Admin lookup temporarily fails.
    }
  }
  const fallbackIso =
    firstSeenIsoByUid.get(uid) ||
    (typeof authTimeSec === 'number' && Number.isFinite(authTimeSec)
      ? new Date(authTimeSec * 1000).toISOString()
      : new Date().toISOString());
  firstSeenIsoByUid.set(uid, fallbackIso);
  if (firstSeenIsoByUid.size > 5000) {
    const oldest = firstSeenIsoByUid.keys().next().value;
    if (oldest) firstSeenIsoByUid.delete(oldest);
  }
  return fallbackIso;
}

function signEntitlementToken(uid: string, ent: StoredEntitlement): string {
  const payload = {
    uid,
    isPro: ent.isPro,
    planTier: ent.planTier,
    planInterval: ent.planInterval,
    status: ent.status,
    currentPeriodEnd: ent.currentPeriodEnd,
    cancelAtPeriodEnd: Boolean(ent.cancelAtPeriodEnd),
    canceledAt: ent.canceledAt || null,
    paymentRail: ent.paymentRail || 'stripe',
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', ENTITLEMENT_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyEntitlementToken(token: unknown, expectedUid: string): StoredEntitlement | null {
  if (typeof token !== 'string' || !token.includes('.') || token.length > 2048) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', ENTITLEMENT_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      uid?: string;
      isPro?: boolean;
      planTier?: BillingPlanTier;
      planInterval?: 'monthly' | 'yearly' | null;
      status?: BillingStatusCode;
      currentPeriodEnd?: string | null;
      cancelAtPeriodEnd?: boolean;
      canceledAt?: string | null;
      paymentRail?: BillingPaymentRail;
      exp?: number;
    };
    if (parsed.uid !== expectedUid) return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    const isPro = Boolean(parsed.isPro);
    const planTier: BillingPlanTier =
      parsed.planTier === 'operator' ? 'operator' : parsed.planTier === 'pro' || isPro ? 'pro' : 'free';
    return {
      isPro,
      planTier,
      planInterval: parsed.planInterval === 'yearly' ? 'yearly' : parsed.planInterval === 'monthly' ? 'monthly' : null,
      status: parsed.status || 'free',
      currentPeriodEnd: typeof parsed.currentPeriodEnd === 'string' ? parsed.currentPeriodEnd : null,
      cancelAtPeriodEnd: Boolean(parsed.cancelAtPeriodEnd),
      canceledAt: typeof parsed.canceledAt === 'string' ? parsed.canceledAt : null,
      paymentRail:
        parsed.paymentRail === 'paystack' || parsed.paymentRail === 'flutterwave' ? parsed.paymentRail : 'stripe',
    };
  } catch {
    return null;
  }
}

function resolvePriceMeta(
  priceId: string | undefined,
  fallbackTier: 'pro' | 'operator' = 'pro',
  fallbackInterval: 'monthly' | 'yearly' | null = null
): { planTier: 'pro' | 'operator'; planInterval: 'monthly' | 'yearly' | null } {
  if (priceId && priceId === stripeOperatorYearlyPriceId) {
    return { planTier: 'operator', planInterval: 'yearly' };
  }
  if (priceId && priceId === stripeOperatorMonthlyPriceId) {
    return { planTier: 'operator', planInterval: 'monthly' };
  }
  if (priceId && priceId === stripeYearlyPriceId) {
    return { planTier: 'pro', planInterval: 'yearly' };
  }
  if (priceId && priceId === stripeMonthlyPriceId) {
    return { planTier: 'pro', planInterval: 'monthly' };
  }
  return { planTier: fallbackTier, planInterval: fallbackInterval || 'monthly' };
}

function recordStripeEntitlement(
  uid: string,
  sub: Stripe.Subscription,
  fallbackInterval: 'monthly' | 'yearly' | null = null,
  fallbackTier: 'pro' | 'operator' = 'pro'
): StoredEntitlement {
  const status: BillingStatusCode =
    sub.status === 'active'
      ? 'active'
      : sub.status === 'trialing'
      ? 'trialing'
      : sub.status === 'past_due' || sub.status === 'unpaid'
      ? 'past_due'
      : 'canceled';
  const isPro = status === 'active' || status === 'trialing';
  const firstPriceId = sub.items?.data?.[0]?.price?.id;
  const metaTier = sub.metadata?.planTier === 'operator' ? 'operator' : fallbackTier;
  const resolved = resolvePriceMeta(firstPriceId, metaTier, fallbackInterval);
  const periodEndUnix = (sub as unknown as { current_period_end?: number }).current_period_end;
  const currentPeriodEnd =
    typeof periodEndUnix === 'number' ? new Date(periodEndUnix * 1000).toISOString() : null;
  const canceledUnix = (sub as unknown as { canceled_at?: number | null }).canceled_at;
  const canceledAt = typeof canceledUnix === 'number' ? new Date(canceledUnix * 1000).toISOString() : null;
  const cancelAtPeriodEnd = Boolean(sub.cancel_at_period_end);
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id;
  if (customerId) {
    stripeCustomerByUid.set(uid, customerId);
    uidByStripeCustomer.set(customerId, uid);
  }
  const ent: StoredEntitlement = {
    isPro,
    planTier: isPro ? resolved.planTier : 'free',
    planInterval: resolved.planInterval,
    status,
    currentPeriodEnd,
    cancelAtPeriodEnd,
    canceledAt,
    stripeCustomerId: customerId,
    paymentRail: 'stripe',
  };
  entitlementsByUid.set(uid, ent);
  void persistServerBillingDoc(uid, ent);
  return ent;
}

async function resolveUidForStripeCustomer(
  customerId: string | undefined,
  metaUid?: unknown
): Promise<string> {
  if (typeof metaUid === 'string' && metaUid.trim()) {
    const cleanUid = metaUid.trim();
    if (customerId) {
      stripeCustomerByUid.set(cleanUid, customerId);
      uidByStripeCustomer.set(customerId, cleanUid);
    }
    return cleanUid;
  }
  if (!customerId) return '';
  const mapped = uidByStripeCustomer.get(customerId);
  if (mapped) return mapped;
  for (const [k, v] of stripeCustomerByUid.entries()) {
    if (v === customerId) {
      uidByStripeCustomer.set(customerId, k);
      return k;
    }
  }
  if (stripeClient) {
    try {
      const cust = await stripeClient.customers.retrieve(customerId);
      if (cust && !('deleted' in cust) && typeof cust.metadata?.uid === 'string' && cust.metadata.uid) {
        uidByStripeCustomer.set(customerId, cust.metadata.uid);
        stripeCustomerByUid.set(cust.metadata.uid, customerId);
        return cust.metadata.uid;
      }
    } catch {
      // Ignore Stripe customer lookup errors
    }
  }
  return '';
}

async function resolveBillingState(
  uid: string,
  entitlementToken?: unknown,
  authTimeSec?: number
): Promise<{
  isPro: boolean;
  planTier: BillingPlanTier;
  hasProAccess: boolean;
  hasOperatorAccess: boolean;
  trialActive: boolean;
  trialDaysRemaining: number;
  trialEndsAt: string | null;
  planInterval: 'monthly' | 'yearly' | null;
  status: BillingStatusCode;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: string | null;
  paymentRail: BillingPaymentRail;
  entitlementToken?: string;
}> {
  let ent = entitlementsByUid.get(uid) || null;

  if (!ent) {
    ent = await loadServerBillingDoc(uid);
  }

  if (!ent && entitlementToken) {
    const verified = verifyEntitlementToken(entitlementToken, uid);
    if (verified && (verified.isPro || verified.status === 'past_due' || verified.status === 'canceled')) {
      ent = verified;
      entitlementsByUid.set(uid, ent);
    }
  }

  if (!ent && stripeClient) {
    const customerId = stripeCustomerByUid.get(uid);
    if (customerId) {
      try {
        const list = await stripeClient.subscriptions.list({
          customer: customerId,
          status: 'all',
          limit: 5,
        });
        const activeSub =
          list.data.find((s) => s.status === 'active' || s.status === 'trialing') ||
          list.data.find((s) => s.status === 'past_due' || s.status === 'unpaid') ||
          list.data[0];
        if (activeSub) {
          ent = recordStripeEntitlement(uid, activeSub);
        }
      } catch {
        // Ignore transient Stripe lookup error
      }
    }
  }

  const creationIso = await resolveAccountCreationIso(uid, authTimeSec);
  const trial = computeTrialStatus(creationIso);
  const isPro = Boolean(ent?.isPro);
  const planTier: BillingPlanTier =
    ent?.planTier === 'operator' && isPro ? 'operator' : isPro ? 'pro' : 'free';
  const hasProAccess = ent?.status === 'past_due' ? false : isPro || trial.trialActive;
  const hasOperatorAccess = ent?.status === 'past_due' ? false : isPro && planTier === 'operator';

  return {
    isPro,
    planTier,
    hasProAccess,
    hasOperatorAccess,
    trialActive: trial.trialActive,
    trialDaysRemaining: trial.trialDaysRemaining,
    trialEndsAt: trial.trialEndsAt,
    planInterval: ent?.planInterval ?? null,
    status: ent?.status ?? (trial.trialActive ? 'trialing' : 'free'),
    currentPeriodEnd: ent?.currentPeriodEnd ?? null,
    cancelAtPeriodEnd: Boolean(ent?.cancelAtPeriodEnd),
    canceledAt: ent?.canceledAt ?? null,
    paymentRail: ent?.paymentRail || 'stripe',
    entitlementToken: ent?.isPro ? signEntitlementToken(uid, ent) : undefined,
  };
}

async function requireProOrTrial(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const uid = req.verifiedUid;
  if (!uid) {
    res.status(401).json({
      error: 'Sign in with Google to continue.',
      code: 'auth_required',
    });
    return;
  }
  const bodyToken =
    req.body && typeof req.body === 'object'
      ? (req.body as Record<string, unknown>).entitlementToken
      : undefined;
  const headerToken = req.headers['x-forma-entitlement'];
  const state = await resolveBillingState(uid, bodyToken ?? headerToken, req.authTimeSec);
  if (!state.hasProAccess) {
    res.status(402).json({
      error: PRO_TRIAL_ENDED_ERROR,
      code: 'pro_required',
    });
    return;
  }
  next();
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Stripe Webhook MUST be mounted with raw body BEFORE express.json()
  app.post(
    '/api/billing/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    async (req, res) => {
      if (!stripeClient || !stripeWebhookSecret) {
        res.status(503).json({ error: 'Stripe webhook is not configured.' });
        return;
      }
      const sig = req.headers['stripe-signature'];
      if (typeof sig !== 'string' || !sig) {
        res.status(400).json({ error: 'Missing Stripe signature.' });
        return;
      }
      let event: Stripe.Event;
      try {
        event = stripeClient.webhooks.constructEvent(req.body as Buffer, sig, stripeWebhookSecret);
      } catch {
        res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
        return;
      }

      if (
        event.type === 'customer.subscription.created' ||
        event.type === 'customer.subscription.updated' ||
        event.type === 'customer.subscription.deleted'
      ) {
        const sub = event.data.object as Stripe.Subscription;
        const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id;
        const uid = await resolveUidForStripeCustomer(customerId, sub.metadata?.uid);
        if (uid) {
          const ent = recordStripeEntitlement(uid, sub);
          if (ent.isPro) {
            void recordCohortSeatActivation(`uid:${uid}`);
          }
        }
      } else if (event.type === 'invoice.payment_failed' || event.type === 'invoice.paid') {
        const invoice = event.data.object as Stripe.Invoice & { subscription?: string | Stripe.Subscription };
        const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
        const subId =
          typeof invoice.subscription === 'string' ? invoice.subscription : invoice.subscription?.id;
        const uid = await resolveUidForStripeCustomer(customerId);
        if (uid && subId) {
          try {
            const sub = await stripeClient.subscriptions.retrieve(subId);
            recordStripeEntitlement(uid, sub);
          } catch {
            if (event.type === 'invoice.payment_failed') {
              const prev = entitlementsByUid.get(uid);
              const nextEnt: StoredEntitlement = {
                isPro: false,
                planTier: prev?.planTier ?? 'free',
                planInterval: prev?.planInterval ?? 'monthly',
                status: 'past_due',
                currentPeriodEnd: prev?.currentPeriodEnd ?? null,
                cancelAtPeriodEnd: Boolean(prev?.cancelAtPeriodEnd),
                canceledAt: prev?.canceledAt ?? null,
                stripeCustomerId: customerId || prev?.stripeCustomerId,
                paymentRail: 'stripe',
              };
              entitlementsByUid.set(uid, nextEnt);
              void persistServerBillingDoc(uid, nextEnt);
            }
          }
        }
      } else if (event.type === 'checkout.session.completed') {
        const session = event.data.object as Stripe.Checkout.Session;
        const uid =
          (typeof session.client_reference_id === 'string' && session.client_reference_id) ||
          (typeof session.metadata?.uid === 'string' && session.metadata.uid) ||
          '';
        const customerId =
          typeof session.customer === 'string' ? session.customer : session.customer?.id;
        if (uid && customerId) {
          stripeCustomerByUid.set(uid, customerId);
          uidByStripeCustomer.set(customerId, uid);
        }
        const subId =
          typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
        if (uid && subId) {
          try {
            const sub = await stripeClient.subscriptions.retrieve(subId);
            const ent = recordStripeEntitlement(
              uid,
              sub,
              session.metadata?.interval === 'yearly' ? 'yearly' : 'monthly',
              session.metadata?.planTier === 'operator' ? 'operator' : 'pro'
            );
            if (ent.isPro) {
              void recordCohortSeatActivation(`uid:${uid}`);
            }
          } catch {
            // Will reconcile via verify-session or subscription webhook
          }
        }
      }

      res.json({ received: true });
    }
  );

  app.use(express.json({ limit: '128kb' }));
  app.use(
    (
      err: { status?: number; statusCode?: number; type?: string } & Error,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (!err) {
        next();
        return;
      }
      if (err.type === 'entity.too.large' || err.status === 413 || err.statusCode === 413) {
        res.status(413).json({ error: 'Request payload is too large.' });
        return;
      }
      if (err instanceof SyntaxError && 'body' in err) {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }
      const status = typeof err.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({ error: 'Unexpected server error.' });
    }
  );

  app.set('trust proxy', 1);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim() && adminApp),
      requiresAuth: true,
      stripeConfigured: Boolean(stripeClient),
      pushConfigured: webPushReady,
    });
  });

  // ---------------------------------------------------------
  // Web Push Routes
  // ---------------------------------------------------------
  app.get('/api/push/vapid-public-key', (_req, res) => {
    if (!webPushReady || !activeVapidPublicKey) {
      res.status(503).json({ error: 'Push notifications are temporarily unavailable.' });
      return;
    }
    res.json({ publicKey: activeVapidPublicKey, persistent: vapidPersistent });
  });

  app.post('/api/push/subscribe', requireFirebaseAuth, requireProOrTrial, (req: AuthenticatedRequest, res) => {
    if (!webPushReady) {
      res.status(503).json({ error: 'Push notifications are not configured.' });
      return;
    }
    const uid = req.verifiedUid!;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawSub = body.subscription as {
      endpoint?: unknown;
      keys?: { p256dh?: unknown; auth?: unknown };
    } | null;

    if (
      !rawSub ||
      !isSafeWebPushEndpoint(rawSub.endpoint) ||
      !rawSub.keys ||
      typeof rawSub.keys.p256dh !== 'string' ||
      typeof rawSub.keys.auth !== 'string' ||
      !rawSub.keys.p256dh.trim() ||
      !rawSub.keys.auth.trim()
    ) {
      res.status(400).json({ error: 'Invalid push subscription payload.' });
      return;
    }

    const timeHHMM = isSafeTime(body.timeHHMM) ? String(body.timeHHMM).trim() : '08:30';
    const timeZone = normalizeTimeZone(body.timeZone);
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : true;

    const cleanSub: webpush.PushSubscription = {
      endpoint: rawSub.endpoint.trim(),
      keys: {
        p256dh: rawSub.keys.p256dh.trim().slice(0, 256),
        auth: rawSub.keys.auth.trim().slice(0, 128),
      },
    };

    const existing = pushSubscriptionsByUid.get(uid) || [];
    const filtered = existing.filter((entry) => entry.subscription.endpoint !== cleanSub.endpoint);
    filtered.push({
      subscription: cleanSub,
      timeHHMM,
      timeZone,
      enabled,
    });
    pushSubscriptionsByUid.set(uid, filtered.slice(-5));
    res.json({ ok: true, count: Math.min(filtered.length, 5) });
  });

  app.post('/api/push/unsubscribe', requireFirebaseAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.verifiedUid!;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
    const existing = pushSubscriptionsByUid.get(uid) || [];
    const next = endpoint
      ? existing.filter((entry) => entry.subscription.endpoint !== endpoint)
      : [];
    if (next.length === 0) pushSubscriptionsByUid.delete(uid);
    else pushSubscriptionsByUid.set(uid, next);
    res.json({ ok: true });
  });

  app.post('/api/push/test', requireFirebaseAuth, requireProOrTrial, async (req: AuthenticatedRequest, res) => {
    if (!webPushReady) {
      res.status(503).json({ error: 'Push notifications are temporarily unavailable.' });
      return;
    }
    const uid = req.verifiedUid!;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const targetEndpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
    const subs = pushSubscriptionsByUid.get(uid) || [];
    const targets = targetEndpoint
      ? subs.filter((s) => s.subscription.endpoint === targetEndpoint)
      : subs;

    if (targets.length === 0) {
      res.status(404).json({
        error: 'No active push subscription found for this device yet.',
      });
      return;
    }

    const payload = JSON.stringify({
      title: 'FORMA by Amstreem',
      body: 'Background push active — your morning clarity briefing is ready.',
      url: '/?autostart=1',
      tag: 'forma-push-test',
    });

    let sentCount = 0;
    const validSubs: StoredPushSub[] = [];
    for (const entry of subs) {
      if (!targets.includes(entry)) {
        validSubs.push(entry);
        continue;
      }
      try {
        await webpush.sendNotification(entry.subscription, payload);
        sentCount += 1;
        validSubs.push(entry);
      } catch (err) {
        const statusCode = (err as { statusCode?: number }).statusCode;
        if (statusCode !== 404 && statusCode !== 410) {
          validSubs.push(entry);
        }
      }
    }
    if (validSubs.length === 0) pushSubscriptionsByUid.delete(uid);
    else pushSubscriptionsByUid.set(uid, validSubs);

    res.json({
      sentCount,
      message:
        sentCount > 0
          ? `Delivered background notification to ${sentCount} device${sentCount === 1 ? '' : 's'}.`
          : 'Push service rejected the expired subscription — please re-enable notifications.',
    });
  });

  // ---------------------------------------------------------
  // Billing & Entitlement Routes (Stripe + Paystack + Flutterwave)
  // ---------------------------------------------------------
  app.get('/api/billing/cohort', async (_req, res) => {
    const cohort = await loadCohortSnapshot();
    res.json(cohort);
  });

  app.get('/api/billing/config', async (_req, res) => {
    const cohort = await loadCohortSnapshot();
    res.json({
      stripeConfigured: Boolean(stripeClient),
      monthlyConfigured: Boolean(stripeClient && stripeMonthlyPriceId),
      yearlyConfigured: Boolean(stripeClient && stripeYearlyPriceId),
      operatorMonthlyConfigured: Boolean(stripeClient && stripeOperatorMonthlyPriceId),
      operatorYearlyConfigured: Boolean(stripeClient && stripeOperatorYearlyPriceId),
      webhookConfigured: Boolean(stripeClient && stripeWebhookSecret),
      paystackConfigured: Boolean(paystackSecretKey),
      flutterwaveConfigured: Boolean(flutterwaveSecretKey),
      cohort,
    });
  });

  app.post('/api/billing/status', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const uid = req.verifiedUid!;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    await hydrateMonthlyUsageFromStore(uid, getUtcMonthKey());
    const state = await resolveBillingState(uid, body.entitlementToken, req.authTimeSec);
    res.json({
      ...state,
      aiUsage: getMonthlyUsageSnapshot(uid, state),
    });
  });

  app.post('/api/billing/checkout', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    if (!stripeClient) {
      res.status(503).json({
        error: 'Stripe Checkout is not configured on this server yet.',
        code: 'stripe_unconfigured',
      });
      return;
    }
    const uid = req.verifiedUid!;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const interval: 'monthly' | 'yearly' = body.interval === 'yearly' ? 'yearly' : 'monthly';
    const planTier: 'pro' | 'operator' = body.planId === 'operator' ? 'operator' : 'pro';
    const priceId =
      planTier === 'operator'
        ? interval === 'yearly'
          ? stripeOperatorYearlyPriceId
          : stripeOperatorMonthlyPriceId
        : interval === 'yearly'
        ? stripeYearlyPriceId
        : stripeMonthlyPriceId;
    if (!priceId) {
      res.status(503).json({
        error: `Stripe ${planTier} ${interval} price ID is not configured yet.`,
        code: 'price_unconfigured',
      });
      return;
    }

    try {
      const baseUrl = resolveAppBaseUrl(req);
      const currentState = await resolveBillingState(
        uid,
        body.entitlementToken ?? req.headers['x-forma-entitlement'],
        req.authTimeSec
      );
      const existingCustomerId =
        stripeCustomerByUid.get(uid) || entitlementsByUid.get(uid)?.stripeCustomerId;

      if (
        existingCustomerId &&
        (currentState.isPro || currentState.status === 'past_due')
      ) {
        const portal = await stripeClient.billingPortal.sessions.create({
          customer: existingCustomerId,
          return_url: `${baseUrl}/?autostart=1`,
        });
        res.json({
          portalUrl: portal.url,
          alreadySubscribed: true,
        });
        return;
      }

      const session = await stripeClient.checkout.sessions.create({
        mode: 'subscription',
        line_items: [{ price: priceId, quantity: 1 }],
        client_reference_id: uid,
        ...(existingCustomerId ? { customer: existingCustomerId } : {}),
        metadata: { uid, interval, planTier },
        subscription_data: {
          metadata: { uid, interval, planTier },
        },
        allow_promotion_codes: true,
        success_url: `${baseUrl}/?autostart=1&checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/?autostart=1&checkout=canceled`,
      });
      if (!session.url) {
        res.status(502).json({ error: 'Stripe Checkout did not return a redirect URL.' });
        return;
      }
      res.json({ url: session.url });
    } catch {
      res.status(502).json({ error: 'Could not initialize Stripe Checkout session.' });
    }
  });

  app.post('/api/billing/verify-session', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    if (!stripeClient) {
      res.status(503).json({ error: 'Stripe billing is not configured on this server.' });
      return;
    }
    const uid = req.verifiedUid!;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
    if (!sessionId || !sessionId.startsWith('cs_') || sessionId.length > 200) {
      res.status(400).json({ error: 'Invalid Stripe session identifier.' });
      return;
    }
    try {
      const session = await stripeClient.checkout.sessions.retrieve(sessionId, {
        expand: ['subscription'],
      });
      const ownerMatch =
        session.client_reference_id === uid || session.metadata?.uid === uid;
      if (!ownerMatch) {
        res.status(403).json({ error: 'This checkout session belongs to another account.' });
        return;
      }
      const subObj =
        session.subscription && typeof session.subscription !== 'string'
          ? session.subscription
          : null;
      if (!subObj) {
        res.status(400).json({ error: 'Checkout subscription is not active yet.' });
        return;
      }
      const fallbackInterval = session.metadata?.interval === 'yearly' ? 'yearly' : 'monthly';
      const fallbackTier = session.metadata?.planTier === 'operator' ? 'operator' : 'pro';
      const ent = recordStripeEntitlement(uid, subObj, fallbackInterval, fallbackTier);
      if (ent.isPro) {
        void recordCohortSeatActivation(`uid:${uid}`);
      }
      const creationIso = await resolveAccountCreationIso(uid, req.authTimeSec);
      const trial = computeTrialStatus(creationIso);
      const billingSummary = {
        isPro: ent.isPro,
        planTier: ent.planTier,
        hasProAccess: ent.status === 'past_due' ? false : ent.isPro || trial.trialActive,
        hasOperatorAccess: ent.status === 'past_due' ? false : ent.isPro && ent.planTier === 'operator',
        trialActive: trial.trialActive,
      };
      res.json({
        ...billingSummary,
        trialDaysRemaining: trial.trialDaysRemaining,
        trialEndsAt: trial.trialEndsAt,
        planInterval: ent.planInterval,
        status: ent.status,
        currentPeriodEnd: ent.currentPeriodEnd,
        cancelAtPeriodEnd: Boolean(ent.cancelAtPeriodEnd),
        canceledAt: ent.canceledAt ?? null,
        paymentRail: 'stripe',
        entitlementToken: ent.isPro ? signEntitlementToken(uid, ent) : undefined,
        aiUsage: getMonthlyUsageSnapshot(uid, billingSummary),
      });
    } catch {
      res.status(502).json({ error: 'Could not verify Stripe session status.' });
    }
  });

  app.post('/api/billing/paystack/initialize', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    if (!paystackSecretKey) {
      res.status(503).json({ error: 'Paystack is not configured on this server yet.' });
      return;
    }
    const uid = req.verifiedUid!;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const interval: 'monthly' | 'yearly' = body.interval === 'yearly' ? 'yearly' : 'monthly';
    const planTier: 'pro' | 'operator' = body.planId === 'operator' ? 'operator' : 'pro';
    const cohort = await loadCohortSnapshot();
    const usdAmount =
      planTier === 'operator'
        ? interval === 'yearly'
          ? 129
          : 14.09
        : interval === 'yearly'
        ? cohort.activeProYearlyUsd
        : cohort.activeProMonthlyUsd;
    try {
      const userRecord = adminApp ? await getAuth(adminApp).getUser(uid).catch(() => null) : null;
      const email =
        (typeof userRecord?.email === 'string' && userRecord.email) ||
        (typeof body.email === 'string' && body.email.includes('@') ? body.email.trim() : '');
      if (!email) {
        res.status(400).json({ error: 'A verified account email is required for Paystack checkout.' });
        return;
      }
      const baseUrl = resolveAppBaseUrl(req);
      const reference = `forma_${planTier}_${interval}_${uid.slice(0, 8)}_${Date.now()}`;
      const psRes = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${paystackSecretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          amount: Math.round(usdAmount * 100),
          currency: 'USD',
          reference,
          callback_url: `${baseUrl}/?autostart=1&checkout=paystack&reference=${encodeURIComponent(reference)}`,
          metadata: { uid, planTier, interval },
        }),
      });
      const psJson = (await psRes.json().catch(() => null)) as {
        status?: boolean;
        message?: string;
        data?: { authorization_url?: string };
      } | null;
      if (!psRes.ok || !psJson?.status || !psJson.data?.authorization_url) {
        res.status(502).json({ error: psJson?.message || 'Could not start Paystack checkout.' });
        return;
      }
      res.json({ url: psJson.data.authorization_url, reference });
    } catch {
      res.status(502).json({ error: 'Could not initialize Paystack checkout session.' });
    }
  });

  app.post('/api/billing/paystack/verify', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    if (!paystackSecretKey) {
      res.status(503).json({ error: 'Paystack is not configured on this server yet.' });
      return;
    }
    const uid = req.verifiedUid!;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const reference = typeof body.reference === 'string' ? body.reference.trim() : '';
    if (!reference || reference.length > 160 || !/^[A-Za-z0-9_.-]+$/.test(reference)) {
      res.status(400).json({ error: 'Invalid Paystack transaction reference.' });
      return;
    }
    try {
      const verifyRes = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        {
          headers: { Authorization: `Bearer ${paystackSecretKey}` },
        }
      );
      const verifyJson = (await verifyRes.json().catch(() => null)) as {
        status?: boolean;
        data?: {
          status?: string;
          metadata?: { uid?: string; planTier?: string; interval?: string };
        };
      } | null;
      if (!verifyRes.ok || !verifyJson?.status || verifyJson.data?.status !== 'success') {
        res.status(400).json({ error: 'Paystack transaction has not completed.' });
        return;
      }
      if (verifyJson.data.metadata?.uid && verifyJson.data.metadata.uid !== uid) {
        res.status(403).json({ error: 'This payment reference belongs to another account.' });
        return;
      }
      const planTier: 'pro' | 'operator' =
        verifyJson.data.metadata?.planTier === 'operator' ? 'operator' : 'pro';
      const planInterval: 'monthly' | 'yearly' =
        verifyJson.data.metadata?.interval === 'yearly' ? 'yearly' : 'monthly';
      const periodDays = planInterval === 'yearly' ? 365 : 30;
      const currentPeriodEnd = new Date(Date.now() + periodDays * 86_400_000).toISOString();
      const ent: StoredEntitlement = {
        isPro: true,
        planTier,
        planInterval,
        status: 'active',
        currentPeriodEnd,
        cancelAtPeriodEnd: true,
        canceledAt: null,
        paymentRail: 'paystack',
      };
      entitlementsByUid.set(uid, ent);
      void persistServerBillingDoc(uid, ent);
      void recordCohortSeatActivation(`uid:${uid}`);
      const state = await resolveBillingState(uid, undefined, req.authTimeSec);
      res.json({ ...state, aiUsage: getMonthlyUsageSnapshot(uid, state) });
    } catch {
      res.status(502).json({ error: 'Could not verify Paystack payment.' });
    }
  });

  app.post('/api/billing/flutterwave/initialize', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    if (!flutterwaveSecretKey) {
      res.status(503).json({ error: 'Flutterwave is not configured on this server yet.' });
      return;
    }
    const uid = req.verifiedUid!;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const interval: 'monthly' | 'yearly' = body.interval === 'yearly' ? 'yearly' : 'monthly';
    const planTier: 'pro' | 'operator' = body.planId === 'operator' ? 'operator' : 'pro';
    const cohort = await loadCohortSnapshot();
    const usdAmount =
      planTier === 'operator'
        ? interval === 'yearly'
          ? 129
          : 14.09
        : interval === 'yearly'
        ? cohort.activeProYearlyUsd
        : cohort.activeProMonthlyUsd;
    try {
      const userRecord = adminApp ? await getAuth(adminApp).getUser(uid).catch(() => null) : null;
      const email =
        (typeof userRecord?.email === 'string' && userRecord.email) ||
        (typeof body.email === 'string' && body.email.includes('@') ? body.email.trim() : '');
      if (!email) {
        res.status(400).json({ error: 'A verified account email is required for Flutterwave checkout.' });
        return;
      }
      const baseUrl = resolveAppBaseUrl(req);
      const txRef = `forma_flw_${planTier}_${interval}_${uid.slice(0, 8)}_${Date.now()}`;
      const flwRes = await fetch('https://api.flutterwave.com/v3/payments', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${flutterwaveSecretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          tx_ref: txRef,
          amount: usdAmount,
          currency: 'USD',
          redirect_url: `${baseUrl}/?autostart=1&checkout=flutterwave`,
          customer: { email, name: userRecord?.displayName || 'FORMA Member' },
          meta: { uid, planTier, interval },
          customizations: {
            title: `FORMA ${planTier === 'operator' ? 'Operator' : 'Pro'}`,
            description: `${interval === 'yearly' ? 'Annual' : 'Monthly'} membership`,
          },
        }),
      });
      const flwJson = (await flwRes.json().catch(() => null)) as {
        status?: string;
        message?: string;
        data?: { link?: string };
      } | null;
      if (!flwRes.ok || flwJson?.status !== 'success' || !flwJson.data?.link) {
        res.status(502).json({ error: flwJson?.message || 'Could not start Flutterwave checkout.' });
        return;
      }
      res.json({ url: flwJson.data.link, txRef });
    } catch {
      res.status(502).json({ error: 'Could not initialize Flutterwave checkout session.' });
    }
  });

  app.post('/api/billing/flutterwave/verify', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    if (!flutterwaveSecretKey) {
      res.status(503).json({ error: 'Flutterwave is not configured on this server yet.' });
      return;
    }
    const uid = req.verifiedUid!;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const transactionId = typeof body.transactionId === 'string' ? body.transactionId.trim() : '';
    if (!transactionId || !/^\d{1,32}$/.test(transactionId)) {
      res.status(400).json({ error: 'Invalid Flutterwave transaction identifier.' });
      return;
    }
    try {
      const verifyRes = await fetch(
        `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`,
        {
          headers: { Authorization: `Bearer ${flutterwaveSecretKey}` },
        }
      );
      const verifyJson = (await verifyRes.json().catch(() => null)) as {
        status?: string;
        data?: {
          status?: string;
          meta?: { uid?: string; planTier?: string; interval?: string };
        };
      } | null;
      if (!verifyRes.ok || verifyJson?.status !== 'success' || verifyJson.data?.status !== 'successful') {
        res.status(400).json({ error: 'Flutterwave transaction has not completed.' });
        return;
      }
      if (verifyJson.data.meta?.uid && verifyJson.data.meta.uid !== uid) {
        res.status(403).json({ error: 'This transaction belongs to another account.' });
        return;
      }
      const planTier: 'pro' | 'operator' =
        verifyJson.data.meta?.planTier === 'operator' ? 'operator' : 'pro';
      const planInterval: 'monthly' | 'yearly' =
        verifyJson.data.meta?.interval === 'yearly' ? 'yearly' : 'monthly';
      const periodDays = planInterval === 'yearly' ? 365 : 30;
      const currentPeriodEnd = new Date(Date.now() + periodDays * 86_400_000).toISOString();
      const ent: StoredEntitlement = {
        isPro: true,
        planTier,
        planInterval,
        status: 'active',
        currentPeriodEnd,
        cancelAtPeriodEnd: true,
        canceledAt: null,
        paymentRail: 'flutterwave',
      };
      entitlementsByUid.set(uid, ent);
      void persistServerBillingDoc(uid, ent);
      void recordCohortSeatActivation(`uid:${uid}`);
      const state = await resolveBillingState(uid, undefined, req.authTimeSec);
      res.json({ ...state, aiUsage: getMonthlyUsageSnapshot(uid, state) });
    } catch {
      res.status(502).json({ error: 'Could not verify Flutterwave payment.' });
    }
  });

  app.post('/api/billing/portal', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    if (!stripeClient) {
      res.status(503).json({ error: 'Stripe billing is not configured on this server.' });
      return;
    }
    const uid = req.verifiedUid!;
    let customerId =
      stripeCustomerByUid.get(uid) || entitlementsByUid.get(uid)?.stripeCustomerId;
    if (!customerId) {
      const stored = await loadServerBillingDoc(uid);
      customerId = stored?.stripeCustomerId;
    }
    if (!customerId) {
      res.status(400).json({
        error: 'No Stripe customer record is linked to this session yet.',
      });
      return;
    }
    try {
      const baseUrl = resolveAppBaseUrl(req);
      const portal = await stripeClient.billingPortal.sessions.create({
        customer: customerId,
        return_url: `${baseUrl}/?autostart=1`,
      });
      res.json({ url: portal.url });
    } catch {
      res.status(502).json({ error: 'Could not create billing portal session.' });
    }
  });

  // ---------------------------------------------------------
  // POST /api/ai/architect/discover — Conversational Discovery
  // ---------------------------------------------------------
  app.post('/api/ai/architect/discover', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const startedAt = Date.now();
    try {
      const uid = req.verifiedUid!;
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const billing = await resolveBillingState(
        uid,
        body.entitlementToken ?? req.headers['x-forma-entitlement'],
        req.authTimeSec
      );
      await hydrateMonthlyUsageFromStore(uid, getUtcMonthKey());
      const usageBefore = getMonthlyUsageSnapshot(uid, billing);
      if (usageBefore.remaining <= 0) {
        logAiAudit('/api/ai/architect/discover', uid, billing.hasProAccess ? 429 : 402, startedAt);
        res.status(billing.hasProAccess ? 429 : 402).json({
          error: billing.hasProAccess
            ? `You have reached this month’s ${usageBefore.limit}-run fair-use allowance. Your quota resets on the 1st of next month.`
            : 'You have used all 12 monthly Personal AI runs on FORMA Free. Upgrade to FORMA Pro ($6.49/mo or $59/yr) for 250 monthly runs across all 8 Intelligence Engines.',
          code: billing.hasProAccess ? 'pro_quota_exceeded' : 'free_quota_exceeded',
          aiUsage: usageBefore,
        });
        return;
      }

      const messages = formatTranscript(body.messages);
      const currentCaps = filterAllowed(body.currentCapabilities, ALLOWED_CAPABILITIES);
      const currentSections = filterAllowed(body.currentOverviewSections, ALLOWED_OVERVIEW_SECTIONS);

      if (messages.length === 0) {
        logAiAudit('/api/ai/architect/discover', uid, 400, startedAt);
        res.status(400).json({
          error: 'Share a quick message so FORMA can start understanding your routine.',
          code: 'validation',
        });
        return;
      }

      const ai = getGeminiClient();
      const userTurnCount = messages.filter((m) => m.role === 'user').length;
      const systemInstruction = [
        'You are FORMA’s Personal Environment Setup guide.',
        'Your job is to have a calm, warm, natural 2–4 turn conversation to understand how this person lives, works, studies, creates, and what feels overwhelming right now.',
        'Ask ONE thoughtful, open-ended follow-up question per turn (never a long questionnaire).',
        'Do NOT list technical module names or internal jargon (no "Firestore", "schema", "module ID"). Speak plainly like a thoughtful personal architect.',
        'Keep each reply concise (2–3 short sentences).',
        'Provide 3–4 short tap-friendly quickReplies (3–6 words each) that answer your follow-up question.',
        'Maintain a crisp understandingSummary (2–3 sentences) summarizing what you have learned so far in second person ("You are...").',
        `User turns so far: ${userTurnCount}. Set stageHint to "ready" once you know enough about their day-to-day life, priorities, and biggest point of friction (typically after 2–3 user turns), or "continue" if one more follow-up would meaningfully clarify things.`,
      ].join('\n');

      const transcript = messages
        .map((m) => `${m.role === 'user' ? 'User' : 'FORMA'}: ${m.content}`)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: MODEL,
        system_instruction: systemInstruction,
        input: `Current enabled areas: ${currentCaps.join(', ') || 'minimal'}\nCurrent overview sections: ${currentSections.join(', ') || 'default'}\n\nConversation:\n${transcript}`,
        store: false,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: {
                type: 'string',
                description: 'Warm, plain-language acknowledgement plus one crisp follow-up question.',
              },
              stageHint: {
                type: 'string',
                enum: ['continue', 'ready'],
              },
              quickReplies: {
                type: 'array',
                items: { type: 'string' },
                description: '3 to 4 short clickable response options.',
              },
              understandingSummary: {
                type: 'string',
                description: '2-3 concise sentences reflecting what FORMA understands about the user so far.',
              },
              extractedProfile: {
                type: 'object',
                properties: {
                  everydayLife: { type: 'string' },
                  goals: { type: 'string' },
                  responsibilities: { type: 'string' },
                  improveAreas: { type: 'string' },
                  struggles: { type: 'string' },
                  helpWith: { type: 'string' },
                },
              },
            },
            required: ['reply', 'stageHint', 'quickReplies', 'understandingSummary', 'extractedProfile'],
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown>>(interaction.output_text);
      if (!parsed || typeof parsed.reply !== 'string') {
        logAiAudit('/api/ai/architect/discover', req.verifiedUid, 502, startedAt);
        res.status(502).json({
          error: 'FORMA AI returned an unexpected discovery response. Please try again.',
          code: 'unavailable',
        });
        return;
      }

      const rawQuick = Array.isArray(parsed.quickReplies) ? parsed.quickReplies : [];
      const quickReplies = rawQuick
        .map((q) => clampString(q, 60))
        .filter(Boolean)
        .slice(0, 4);

      const rawProfile =
        parsed.extractedProfile && typeof parsed.extractedProfile === 'object'
          ? (parsed.extractedProfile as Record<string, unknown>)
          : {};

      incrementMonthlyUsage(req.verifiedUid!);
      const nextUsage = getMonthlyUsageSnapshot(req.verifiedUid!, billing);
      logAiAudit('/api/ai/architect/discover', req.verifiedUid, 200, startedAt);
      res.json({
        reply: clampString(parsed.reply, 600),
        stageHint: parsed.stageHint === 'ready' || userTurnCount >= 4 ? 'ready' : 'continue',
        quickReplies,
        understandingSummary: clampString(parsed.understandingSummary, 600),
        extractedProfile: {
          everydayLife: clampString(rawProfile.everydayLife, 260) || undefined,
          goals: clampString(rawProfile.goals, 260) || undefined,
          responsibilities: clampString(rawProfile.responsibilities, 260) || undefined,
          improveAreas: clampString(rawProfile.improveAreas, 260) || undefined,
          struggles: clampString(rawProfile.struggles, 260) || undefined,
          helpWith: clampString(rawProfile.helpWith, 260) || undefined,
        },
        usage: nextUsage,
      });
    } catch (err) {
      const info = extractGeminiError(err);
      logAiAudit('/api/ai/architect/discover', req.verifiedUid, info.status, startedAt);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  // ---------------------------------------------------------
  // POST /api/ai/architect — Personal Environment Proposal
  // ---------------------------------------------------------
  app.post('/api/ai/architect', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const startedAt = Date.now();
    try {
      const uid = req.verifiedUid!;
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const billing = await resolveBillingState(
        uid,
        body.entitlementToken ?? req.headers['x-forma-entitlement'],
        req.authTimeSec
      );
      await hydrateMonthlyUsageFromStore(uid, getUtcMonthKey());
      const usageBefore = getMonthlyUsageSnapshot(uid, billing);
      if (usageBefore.remaining <= 0) {
        logAiAudit('/api/ai/architect', uid, billing.hasProAccess ? 429 : 402, startedAt);
        res.status(billing.hasProAccess ? 429 : 402).json({
          error: billing.hasProAccess
            ? `You have reached this month’s ${usageBefore.limit}-run fair-use allowance. Your quota resets on the 1st of next month.`
            : 'You have used all 12 monthly Personal AI runs on FORMA Free. Upgrade to FORMA Pro ($6.49/mo or $59/yr) for 250 monthly runs across all 8 Intelligence Engines.',
          code: billing.hasProAccess ? 'pro_quota_exceeded' : 'free_quota_exceeded',
          aiUsage: usageBefore,
        });
        return;
      }
      const mode = body.mode === 'customise' ? 'customise' : 'discover';
      const promptText = clampString(body.prompt, 1500);
      const understandingText = clampString(body.understandingSummary, 800);
      const answers = body.answers && typeof body.answers === 'object' ? (body.answers as Record<string, unknown>) : {};
      const messages = formatTranscript(body.messages);

      const currentCaps = filterAllowed(body.currentCapabilities, ALLOWED_CAPABILITIES);
      const currentSections = filterAllowed(body.currentOverviewSections, ALLOWED_OVERVIEW_SECTIONS);

      const transcriptText = messages
        .map((m) => `${m.role === 'user' ? 'User' : 'FORMA'}: ${m.content}`)
        .join('\n');

      const safeContext =
        mode === 'customise'
          ? [
              `User customisation request: ${promptText}`,
              understandingText ? `Current understanding: ${understandingText}` : '',
            ]
              .filter(Boolean)
              .join('\n')
          : [
              understandingText ? `Confirmed understanding: ${understandingText}` : '',
              `Everyday life: ${clampString(answers.everydayLife || answers.roles, 400)}`,
              `Goals & achievements: ${clampString(answers.achievements || answers.priorities, 400)}`,
              `Responsibilities: ${clampString(answers.responsibilities, 400)}`,
              `Areas to improve: ${clampString(answers.improveAreas || answers.areas, 400)}`,
              `What feels overwhelming: ${clampString(answers.struggles || answers.friction, 400)}`,
              `What FORMA should help with: ${clampString(answers.helpWith, 400)}`,
              promptText ? `Additional context: ${promptText}` : '',
              transcriptText ? `Discovery conversation:\n${transcriptText}` : '',
            ]
              .filter((line) => line && !line.endsWith(': '))
              .join('\n');

      if (!safeContext.trim()) {
        logAiAudit('/api/ai/architect', req.verifiedUid, 400, startedAt);
        res.status(400).json({
          error: 'Please share a brief description so FORMA can tailor your environment.',
          code: 'validation',
        });
        return;
      }

      const ai = getGeminiClient();
      const systemInstruction = [
        'You are the FORMA Personal Environment Architect.',
        'FORMA has five fixed primary destinations: overview, organise, knowledge, create, and growth.',
        'Optional capabilities allowlist (ONLY enable what genuinely fits the user):',
        '- habits (daily consistency & routines inside Growth)',
        '- health (workouts, sleep, energy, training logs inside Growth)',
        '- contacts (people notes & follow-ups inside Knowledge)',
        '- academics (courses, GPA, exams inside Knowledge)',
        '- agency (client pipeline & retainers inside Organise)',
        '- finance (accounts, cashflow & subscriptions inside Organise)',
        'Overview sections allowlist: today, focus, priorities, upcoming, habits, projects, lifeBalance, scratchpad.',
        'Always include "today" and "priorities" in recommendedOverviewSections, ordered by what matters most to THIS user.',
        'Never include "habits" in recommendedOverviewSections unless "habits" is in recommendedCapabilities.',
        'Explain BOTH why each recommended capability is enabled (`reasoning`) AND why unused capabilities stay hidden for now (`hiddenReasons`).',
        'Include 2–4 concise, concrete `workflows` describing how the user will actually use their tailored FORMA day-to-day.',
        'Choose the most fitting `defaultDestination` (usually "overview", occasionally "organise", "knowledge", "create", or "growth" if clearly dominant).',
        'Tone: calm, adult, thoughtful, zero hype, zero guilt.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: MODEL,
        system_instruction: systemInstruction,
        input: `${safeContext}\n\nCurrent enabled capabilities: ${currentCaps.join(', ') || 'none'}\nCurrent overview sections: ${currentSections.join(', ') || 'default'}`,
        store: false,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: {
                type: 'string',
                description: '2-3 concise sentences explaining the proposed environment and why it fits.',
              },
              understandingSummary: {
                type: 'string',
                description: '2 sentences summarizing who this environment is built for.',
              },
              pace: {
                type: 'string',
                enum: ['simple', 'full'],
              },
              defaultDestination: {
                type: 'string',
                enum: [...ALLOWED_DESTINATIONS],
              },
              recommendedCapabilities: {
                type: 'array',
                items: { type: 'string', enum: [...ALLOWED_CAPABILITIES] },
              },
              recommendedOverviewSections: {
                type: 'array',
                items: { type: 'string', enum: [...ALLOWED_OVERVIEW_SECTIONS] },
              },
              reasoning: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    capability: { type: 'string', enum: [...ALLOWED_CAPABILITIES] },
                    reason: { type: 'string' },
                  },
                  required: ['capability', 'reason'],
                },
              },
              hiddenReasons: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    capability: { type: 'string', enum: [...ALLOWED_CAPABILITIES] },
                    reason: { type: 'string' },
                  },
                  required: ['capability', 'reason'],
                },
              },
              workflows: {
                type: 'array',
                items: { type: 'string' },
                description: '2-4 short everyday workflows tailored to this user.',
              },
              suggestedFirstCapture: {
                type: 'string',
                description: 'One concrete short item the user might capture right away.',
              },
            },
            required: [
              'summary',
              'understandingSummary',
              'pace',
              'defaultDestination',
              'recommendedCapabilities',
              'recommendedOverviewSections',
              'reasoning',
              'hiddenReasons',
              'workflows',
            ],
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown>>(interaction.output_text);
      if (!parsed || typeof parsed.summary !== 'string') {
        logAiAudit('/api/ai/architect', req.verifiedUid, 502, startedAt);
        res.status(502).json({
          error: 'FORMA AI returned an unexpected response. Please try again.',
          code: 'unavailable',
        });
        return;
      }

      const recommendedCapabilities = filterAllowed(parsed.recommendedCapabilities, ALLOWED_CAPABILITIES);
      const rawSections = filterAllowed(parsed.recommendedOverviewSections, ALLOWED_OVERVIEW_SECTIONS);
      const ordered = rawSections.filter((s) => s !== 'habits' || recommendedCapabilities.includes('habits'));
      if (!ordered.includes('priorities')) ordered.unshift('priorities');
      if (!ordered.includes('today')) ordered.unshift('today');

      const defaultDestination: DestinationId = (ALLOWED_DESTINATIONS as readonly string[]).includes(
        String(parsed.defaultDestination)
      )
        ? (parsed.defaultDestination as DestinationId)
        : 'overview';

      const sanitizeReasons = (raw: unknown, allowedSet: Set<string>) =>
        (Array.isArray(raw) ? raw : [])
          .filter((r): r is { capability: string; reason: string } => Boolean(r && typeof r === 'object'))
          .map((r) => ({
            capability: clampString(r.capability, 32),
            reason: clampString(r.reason, 220),
          }))
          .filter((r) => allowedSet.has(r.capability) && r.reason)
          .slice(0, 6);

      const enabledSet = new Set<string>(recommendedCapabilities);
      const hiddenSet = new Set<string>(ALLOWED_CAPABILITIES.filter((c) => !enabledSet.has(c)));

      const workflows = (Array.isArray(parsed.workflows) ? parsed.workflows : [])
        .map((w) => clampString(w, 140))
        .filter(Boolean)
        .slice(0, 4);

      incrementMonthlyUsage(req.verifiedUid!);
      const nextUsage = getMonthlyUsageSnapshot(req.verifiedUid!, billing);
      logAiAudit('/api/ai/architect', req.verifiedUid, 200, startedAt);
      res.json({
        summary: clampString(parsed.summary, 600),
        understandingSummary: clampString(parsed.understandingSummary, 500) || understandingText || undefined,
        pace: parsed.pace === 'full' ? 'full' : 'simple',
        defaultDestination,
        recommendedCapabilities,
        recommendedOverviewSections: Array.from(new Set(ordered)),
        reasoning: sanitizeReasons(parsed.reasoning, enabledSet),
        hiddenReasons: sanitizeReasons(parsed.hiddenReasons, hiddenSet),
        workflows,
        suggestedFirstCapture: clampString(parsed.suggestedFirstCapture, 140) || undefined,
        usage: nextUsage,
      });
    } catch (err) {
      const info = extractGeminiError(err);
      logAiAudit('/api/ai/architect', req.verifiedUid, info.status, startedAt);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  // ---------------------------------------------------------
  // POST /api/ai/assist — Unified 8-Engine Operational FORMA AI
  // ---------------------------------------------------------
  app.post('/api/ai/assist', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const startedAt = Date.now();
    try {
      const uid = req.verifiedUid!;
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const message = clampString(body.message, 2000);
      if (!message) {
        logAiAudit('/api/ai/assist', uid, 400, startedAt);
        res.status(400).json({ error: 'Enter a question or instruction for FORMA AI.', code: 'validation' });
        return;
      }

      const rawEngine = typeof body.engine === 'string' ? body.engine.trim() : 'personal';
      const engine: IntelligenceEngineId = (ALLOWED_ENGINES as readonly string[]).includes(rawEngine)
        ? (rawEngine as IntelligenceEngineId)
        : 'personal';

      const billing = await resolveBillingState(
        uid,
        body.entitlementToken ?? req.headers['x-forma-entitlement'],
        req.authTimeSec
      );
      await hydrateMonthlyUsageFromStore(uid, getUtcMonthKey());
      const usageBefore = getMonthlyUsageSnapshot(uid, billing);

      if (PRO_ONLY_ENGINES.has(engine) && !billing.hasProAccess) {
        logAiAudit('/api/ai/assist', uid, 402, startedAt);
        res.status(402).json({
          error:
            'This specialized Intelligence Engine requires FORMA Pro ($6.49/mo or $59/yr). Switch to Personal Intelligence (12 free runs/mo) or upgrade to unlock all 8 engines.',
          code: 'pro_engine_required',
          aiUsage: usageBefore,
        });
        return;
      }

      const destination = clampString(body.destination, 32) || 'overview';
      const activeView = clampString(body.activeView, 32) || 'command';
      const enabledCaps = filterAllowed(body.enabledCapabilities, ALLOWED_CAPABILITIES);
      const contextSummary = clampString(body.contextSummary, 4800);
      const history = formatTranscript(body.history).slice(-6);

      const cacheInput = JSON.stringify({
        engine,
        message,
        destination,
        activeView,
        enabledCaps,
        contextSummary,
        history,
      });
      const cacheKey = `${uid}:${engine}:${crypto.createHash('sha256').update(cacheInput).digest('hex')}`;
      const cachedHit = aiResponseCache.get(cacheKey);
      if (cachedHit && cachedHit.expiresAt > Date.now()) {
        logAiAudit('/api/ai/assist', uid, 200, startedAt, cachedHit.payload.actions.length);
        res.json({
          ...cachedHit.payload,
          cached: true,
          usage: usageBefore,
        });
        return;
      }

      if (usageBefore.remaining <= 0) {
        logAiAudit('/api/ai/assist', uid, billing.hasProAccess ? 429 : 402, startedAt);
        res.status(billing.hasProAccess ? 429 : 402).json({
          error: billing.hasProAccess
            ? `You have reached this month’s ${usageBefore.limit}-run fair-use allowance. Your quota resets on the 1st of next month.`
            : 'You have used all 12 monthly Personal AI runs on FORMA Free. Upgrade to FORMA Pro ($6.49/mo or $59/yr) for 250 monthly runs across all 8 Intelligence Engines.',
          code: billing.hasProAccess ? 'pro_quota_exceeded' : 'free_quota_exceeded',
          aiUsage: usageBefore,
        });
        return;
      }

      const ai = getGeminiClient();
      const systemInstruction = [
        'You are FORMA AI, an intelligent personal operating assistant built for ambitious entrepreneurs, freelancers, and young professionals aged 20–32 who are building their careers, businesses, and personal lives simultaneously.',
        ENGINE_INSTRUCTIONS[engine],
        'Five fixed destinations: overview, organise (tasks, projects, goals, calendar, agency CRM, finance ledger), knowledge (notes vault, inbox, personal CRM contacts, academics), create (writing/drafts studio), growth (habits, gym & health, weekly review).',
        `Currently enabled optional capabilities: ${enabledCaps.join(', ') || 'none'}.`,
        'CRITICAL CAPABILITY BOUNDARY: Never propose create_course unless "academics" is enabled; never propose create_client unless "agency" is enabled; never propose create_finance_entry unless "finance" is enabled; never propose create_habit/toggle_habit_today/delete_habit unless "habits" is enabled — UNLESS you first propose an update_environment action enabling that capability.',
        'You may propose up to 6 coordinated, concrete actions that the user reviews and approves before anything executes.',
        'Use real record IDs ONLY from the provided Workspace snapshot when calling complete_task, update_task, delete_task, update_note, delete_note, update_project_status, toggle_habit_today, or delete_habit. Never invent IDs.',
        'Provide a concise `planSummary` when proposing 1+ actions (what you understood and what the plan will change).',
        'For consequential actions (delete_task, delete_note, delete_habit, create_finance_entry, update_environment), explain the impact clearly in `description`.',
        'Never claim actions have already been saved; present them honestly as proposed steps waiting for approval.',
        'Tone: calm, sharp, practical, intelligent. Zero hype, zero guilt.',
      ].join('\n');

      const historyBlock = history.length
        ? `Recent conversation:\n${history.map((m) => `${m.role === 'user' ? 'User' : 'FORMA AI'}: ${m.content}`).join('\n')}`
        : '';

      const localTodayMatch = contextSummary.match(/Local today date:\s*(\d{4}-\d{2}-\d{2})/);
      const effectiveToday = localTodayMatch ? localTodayMatch[1] : new Date().toISOString().slice(0, 10);

      const userPrompt = [
        `Active engine: ${engine}`,
        `Active destination: ${destination} (view: ${activeView})`,
        `Today: ${effectiveToday}`,
        `Enabled capabilities: ${enabledCaps.join(', ') || 'none'}`,
        contextSummary ? `Workspace snapshot:\n${contextSummary}` : '',
        historyBlock,
        `User request: ${message}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: MODEL,
        system_instruction: systemInstruction,
        input: userPrompt,
        store: false,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: {
                type: 'string',
                description: 'Helpful, calm, concise response grounded in the user’s workspace snapshot.',
              },
              planSummary: {
                type: 'string',
                description: 'Short 1-sentence summary of the coordinated action plan (empty if no actions).',
              },
              actions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: { type: 'string', enum: [...ALLOWED_ACTION_TYPES] },
                    description: { type: 'string' },
                    title: { type: 'string' },
                    body: { type: 'string' },
                    appendBody: { type: 'string' },
                    notes: { type: 'string' },
                    purpose: { type: 'string' },
                    topic: { type: 'string' },
                    cue: { type: 'string' },
                    category: { type: 'string' },
                    priority: { type: 'string', enum: ['now', 'high', 'normal', 'quick'] },
                    status: { type: 'string', enum: ['todo', 'doing', 'done', 'not_started', 'in_progress', 'on_hold', 'completed'] },
                    dueDate: { type: 'string' },
                    dueTime: { type: 'string' },
                    date: { type: 'string' },
                    startTime: { type: 'string' },
                    endTime: { type: 'string' },
                    allDay: { type: 'boolean' },
                    eventKind: { type: 'string', enum: ['event', 'study', 'deadline', 'review'] },
                    kind: { type: 'string', enum: ['project', 'goal', 'milestone'] },
                    actionSteps: { type: 'array', items: { type: 'string' } },
                    taskId: { type: 'string' },
                    noteId: { type: 'string' },
                    projectId: { type: 'string' },
                    habitId: { type: 'string' },
                    code: { type: 'string' },
                    name: { type: 'string' },
                    credits: { type: 'number' },
                    semester: { type: 'string' },
                    company: { type: 'string' },
                    serviceType: { type: 'string' },
                    stage: { type: 'string', enum: ['lead', 'discovery', 'proposal', 'active', 'completed'] },
                    monthlyValue: { type: 'number' },
                    amount: { type: 'number' },
                    txType: { type: 'string', enum: ['income', 'expense', 'balance'] },
                    summary: { type: 'string' },
                    enableCapabilities: { type: 'array', items: { type: 'string', enum: [...ALLOWED_CAPABILITIES] } },
                    disableCapabilities: { type: 'array', items: { type: 'string', enum: [...ALLOWED_CAPABILITIES] } },
                    overviewSections: { type: 'array', items: { type: 'string', enum: [...ALLOWED_OVERVIEW_SECTIONS] } },
                    defaultDestination: { type: 'string', enum: [...ALLOWED_DESTINATIONS] },
                    pace: { type: 'string', enum: ['simple', 'full'] },
                    view: { type: 'string', enum: [...ALLOWED_VIEWS] },
                    label: { type: 'string' },
                  },
                  required: ['type'],
                },
              },
            },
            required: ['reply', 'actions'],
          },
        },
      });

      const parsed = safeJsonParse<{ reply?: unknown; planSummary?: unknown; actions?: unknown }>(
        interaction.output_text
      );
      if (!parsed || typeof parsed.reply !== 'string') {
        logAiAudit('/api/ai/assist', req.verifiedUid, 502, startedAt);
        res.status(502).json({
          error: 'FORMA AI returned an unexpected response. Please try again.',
          code: 'unavailable',
        });
        return;
      }

      const rawActions = Array.isArray(parsed.actions) ? parsed.actions.slice(0, 6) : [];
      // Track capabilities enabled within this same proposal batch so compound requests work cleanly.
      const effectiveCaps = new Set<CapabilityId>(enabledCaps);
      const actions: Record<string, unknown>[] = [];
      const blockedNotes: string[] = [];

      const makeBase = (type: string, description: string, view?: string) => ({
        id: crypto.randomUUID(),
        type,
        risk: CONSEQUENTIAL_ACTIONS.has(type) ? 'consequential' : 'low',
        destination: actionDestination(type, view),
        description: clampString(description, 180) || undefined,
      });

      for (const a of rawActions) {
        if (!a || typeof a !== 'object') continue;
        const item = a as Record<string, unknown>;
        const type = clampString(item.type, 40);
        const desc = clampString(item.description, 180);

        if (type === 'update_environment') {
          const enableCapabilities = filterAllowed(item.enableCapabilities, ALLOWED_CAPABILITIES);
          const disableCapabilities = filterAllowed(item.disableCapabilities, ALLOWED_CAPABILITIES);
          const overviewSections = filterAllowed(item.overviewSections, ALLOWED_OVERVIEW_SECTIONS);
          for (const cap of enableCapabilities) effectiveCaps.add(cap);
          const defaultDestination = (ALLOWED_DESTINATIONS as readonly string[]).includes(
            String(item.defaultDestination)
          )
            ? (item.defaultDestination as DestinationId)
            : undefined;
          actions.push({
            ...makeBase(type, desc || 'Updates your workspace layout and enabled areas.'),
            summary: clampString(item.summary, 300) || 'Update your personal environment',
            enableCapabilities: enableCapabilities.length > 0 ? enableCapabilities : undefined,
            disableCapabilities: disableCapabilities.length > 0 ? disableCapabilities : undefined,
            overviewSections: overviewSections.length > 0 ? overviewSections : undefined,
            defaultDestination,
            pace: item.pace === 'simple' || item.pace === 'full' ? item.pace : undefined,
          });
        } else if (type === 'create_task' && clampString(item.title, 200)) {
          actions.push({
            ...makeBase(type, desc || 'Adds a task in Organise.'),
            title: clampString(item.title, 200),
            priority: ['now', 'high', 'normal', 'quick'].includes(String(item.priority)) ? item.priority : 'normal',
            dueDate: isSafeDate(item.dueDate) ? item.dueDate : undefined,
            dueTime: isSafeTime(item.dueTime) ? item.dueTime : undefined,
            projectId: clampString(item.projectId, 100) || undefined,
            notes: clampString(item.notes, 600) || undefined,
          });
        } else if (type === 'complete_task' && clampString(item.taskId, 100) && clampString(item.title, 200)) {
          actions.push({
            ...makeBase(type, desc || 'Marks an existing task complete.'),
            taskId: clampString(item.taskId, 100),
            title: clampString(item.title, 200),
          });
        } else if (type === 'update_task' && clampString(item.taskId, 100) && clampString(item.title, 200)) {
          actions.push({
            ...makeBase(type, desc || 'Updates task priority, status, or due date.'),
            taskId: clampString(item.taskId, 100),
            title: clampString(item.title, 200),
            status: ['todo', 'doing', 'done'].includes(String(item.status)) ? item.status : undefined,
            priority: ['now', 'high', 'normal', 'quick'].includes(String(item.priority)) ? item.priority : undefined,
            dueDate: isSafeDate(item.dueDate) ? item.dueDate : undefined,
            projectId: clampString(item.projectId, 100) || undefined,
          });
        } else if (type === 'delete_task' && clampString(item.taskId, 100) && clampString(item.title, 200)) {
          actions.push({
            ...makeBase(type, desc || 'Permanently removes this task from Organise.'),
            taskId: clampString(item.taskId, 100),
            title: clampString(item.title, 200),
          });
        } else if (type === 'create_event' && clampString(item.title, 160) && isSafeDate(item.date)) {
          actions.push({
            ...makeBase(type, desc || 'Schedules an event on your calendar.'),
            title: clampString(item.title, 160),
            date: item.date.trim(),
            startTime: isSafeTime(item.startTime) ? item.startTime : undefined,
            endTime: isSafeTime(item.endTime) ? item.endTime : undefined,
            allDay: typeof item.allDay === 'boolean' ? item.allDay : !isSafeTime(item.startTime),
            kind: ['event', 'study', 'deadline', 'review'].includes(String(item.eventKind))
              ? item.eventKind
              : 'event',
            notes: clampString(item.notes, 600) || undefined,
          });
        } else if (type === 'create_inbox' && clampString(item.title, 200)) {
          actions.push({
            ...makeBase(type, desc || 'Captures a quick thought into Knowledge Inbox.'),
            title: clampString(item.title, 200),
            body: clampString(item.body, 2500) || undefined,
          });
        } else if (type === 'create_note' && clampString(item.title, 200)) {
          actions.push({
            ...makeBase(type, desc || 'Creates a new note in Knowledge Vault.'),
            title: clampString(item.title, 200),
            body: clampString(item.body, 6000) || undefined,
            topic: clampString(item.topic, 64) || 'General',
          });
        } else if (
          type === 'update_note' &&
          clampString(item.noteId, 100) &&
          clampString(item.title, 200) &&
          clampString(item.appendBody, 4000)
        ) {
          actions.push({
            ...makeBase(type, desc || 'Appends content to an existing note.'),
            noteId: clampString(item.noteId, 100),
            title: clampString(item.title, 200),
            appendBody: clampString(item.appendBody, 4000),
          });
        } else if (type === 'delete_note' && clampString(item.noteId, 100) && clampString(item.title, 200)) {
          actions.push({
            ...makeBase(type, desc || 'Permanently removes this note from Knowledge.'),
            noteId: clampString(item.noteId, 100),
            title: clampString(item.title, 200),
          });
        } else if (type === 'create_draft' && clampString(item.title, 200)) {
          actions.push({
            ...makeBase(type, desc || 'Starts a new draft inside Create Studio.'),
            title: clampString(item.title, 200),
            body: clampString(item.body, 8000) || undefined,
            topic: clampString(item.topic, 64) || 'Draft',
          });
        } else if (type === 'create_project' && clampString(item.title, 180)) {
          const steps = Array.isArray(item.actionSteps)
            ? item.actionSteps.map((s) => clampString(s, 140)).filter(Boolean).slice(0, 6)
            : [];
          actions.push({
            ...makeBase(type, desc || 'Creates a project or goal in Organise.'),
            title: clampString(item.title, 180),
            purpose: clampString(item.purpose, 400) || undefined,
            kind: ['project', 'goal', 'milestone'].includes(String(item.kind)) ? item.kind : 'project',
            dueDate: isSafeDate(item.dueDate) ? item.dueDate : undefined,
            actionSteps: steps.length > 0 ? steps : undefined,
          });
        } else if (
          type === 'update_project_status' &&
          clampString(item.projectId, 100) &&
          clampString(item.title, 180) &&
          ['not_started', 'in_progress', 'on_hold', 'completed'].includes(String(item.status))
        ) {
          actions.push({
            ...makeBase(type, desc || 'Updates project status in Organise.'),
            projectId: clampString(item.projectId, 100),
            title: clampString(item.title, 180),
            status: item.status,
          });
        } else if (type === 'create_habit' && clampString(item.title, 140)) {
          if (!effectiveCaps.has('habits')) {
            blockedNotes.push('Habits is currently turned off.');
            continue;
          }
          actions.push({
            ...makeBase(type, desc || 'Adds a recurring habit inside Growth.'),
            title: clampString(item.title, 140),
            cue: clampString(item.cue, 200) || undefined,
            category: clampString(item.category, 48) || 'Rhythm',
          });
        } else if (type === 'toggle_habit_today' && clampString(item.habitId, 100) && clampString(item.title, 140)) {
          if (!effectiveCaps.has('habits')) {
            blockedNotes.push('Habits is currently turned off.');
            continue;
          }
          actions.push({
            ...makeBase(type, desc || 'Logs today’s completion for a habit.'),
            habitId: clampString(item.habitId, 100),
            title: clampString(item.title, 140),
          });
        } else if (type === 'delete_habit' && clampString(item.habitId, 100) && clampString(item.title, 140)) {
          if (!effectiveCaps.has('habits')) {
            blockedNotes.push('Habits is currently turned off.');
            continue;
          }
          actions.push({
            ...makeBase(type, desc || 'Removes this habit from Growth.'),
            habitId: clampString(item.habitId, 100),
            title: clampString(item.title, 140),
          });
        } else if (type === 'create_course' && clampString(item.code, 24) && clampString(item.name, 140)) {
          if (!effectiveCaps.has('academics')) {
            blockedNotes.push('Academics is currently turned off. Enable it in Personalise my FORMA first.');
            continue;
          }
          const credits = typeof item.credits === 'number' && Number.isFinite(item.credits) ? Math.min(15, Math.max(0.5, item.credits)) : 3;
          actions.push({
            ...makeBase(type, desc || 'Adds a course inside Knowledge › Academics.'),
            code: clampString(item.code, 24).toUpperCase(),
            name: clampString(item.name, 140),
            credits,
            semester: clampString(item.semester, 48) || undefined,
          });
        } else if (type === 'create_client' && clampString(item.name, 120) && clampString(item.company, 140)) {
          if (!effectiveCaps.has('agency')) {
            blockedNotes.push('Client Pipeline is currently turned off. Enable it in Personalise my FORMA first.');
            continue;
          }
          const monthlyValue =
            typeof item.monthlyValue === 'number' && Number.isFinite(item.monthlyValue)
              ? Math.max(0, Math.min(10_000_000, item.monthlyValue))
              : undefined;
          actions.push({
            ...makeBase(type, desc || 'Adds a client inside Organise › Clients.'),
            name: clampString(item.name, 120),
            company: clampString(item.company, 140),
            serviceType: clampString(item.serviceType, 80) || undefined,
            stage: ['lead', 'discovery', 'proposal', 'active', 'completed'].includes(String(item.stage))
              ? item.stage
              : 'lead',
            monthlyValue,
          });
        } else if (
          type === 'create_finance_entry' &&
          clampString(item.title, 140) &&
          typeof item.amount === 'number' &&
          Number.isFinite(item.amount)
        ) {
          if (!effectiveCaps.has('finance')) {
            blockedNotes.push('Personal Finance is currently turned off. Enable it in Personalise my FORMA first.');
            continue;
          }
          actions.push({
            ...makeBase(type, desc || 'Records a financial entry requiring explicit approval.'),
            title: clampString(item.title, 140),
            amount: Math.max(0, Math.min(100_000_000, Math.abs(item.amount))),
            txType: ['income', 'expense', 'balance'].includes(String(item.txType)) ? item.txType : 'expense',
            category: clampString(item.category, 60) || 'General',
          });
        } else if (type === 'navigate' && (ALLOWED_VIEWS as readonly string[]).includes(String(item.view))) {
          actions.push({
            ...makeBase(type, desc || `Opens ${clampString(item.label, 40) || String(item.view)}.`, String(item.view)),
            view: item.view,
            label: clampString(item.label, 48) || undefined,
          });
        }
      }

      const uniqueNotes = Array.from(new Set(blockedNotes));
      const baseReply = clampString(parsed.reply, 2400);
      const reply = uniqueNotes.length > 0 ? `${baseReply}\n\nNote: ${uniqueNotes.join(' ')}` : baseReply;
      const planSummary = clampString(parsed.planSummary, 240) || undefined;

      incrementMonthlyUsage(uid);
      const nextUsage = getMonthlyUsageSnapshot(uid, billing);

      const responsePayload = {
        reply,
        planSummary,
        actions,
        engine,
      };
      aiResponseCache.set(cacheKey, {
        expiresAt: Date.now() + AI_CACHE_TTL_MS,
        payload: responsePayload,
      });
      if (aiResponseCache.size > 300) {
        const now = Date.now();
        for (const [k, entry] of aiResponseCache.entries()) {
          if (entry.expiresAt <= now) aiResponseCache.delete(k);
        }
        if (aiResponseCache.size > 300) {
          const oldest = aiResponseCache.keys().next().value;
          if (oldest) aiResponseCache.delete(oldest);
        }
      }

      logAiAudit('/api/ai/assist', uid, 200, startedAt, actions.length);
      res.json({
        ...responsePayload,
        cached: false,
        usage: nextUsage,
      });
    } catch (err) {
      const info = extractGeminiError(err);
      logAiAudit('/api/ai/assist', req.verifiedUid, info.status, startedAt);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  // Ensure unknown /api/* routes return JSON 404 in both dev and production
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  const httpServer = http.createServer(app);

  // Mount Vite middleware in dev or static dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        // Attach HMR to the shared HTTP server when enabled so Vite does not
        // bind a separate unproxied port (24678).
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API route not found.' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  // Morning Briefing Background Push Dispatcher (checks every 60s when VAPID is active)
  let pushTimer: ReturnType<typeof setInterval> | null = null;
  if (webPushReady) {
    pushTimer = setInterval(() => {
      void (async () => {
        const now = new Date();
        for (const [uid, subs] of pushSubscriptionsByUid.entries()) {
          const billing = await resolveBillingState(uid);
          if (!billing.hasProAccess) continue;
          for (const entry of subs) {
            if (!entry.enabled) continue;
            const clock = getLocalClockForZone(entry.timeZone, now);
            if (clock.hhmm >= entry.timeHHMM && entry.lastSentLocalDate !== clock.dateIso) {
              entry.lastSentLocalDate = clock.dateIso;
              const payload = JSON.stringify({
                title: 'FORMA · 3-Minute Morning Briefing',
                body: '1 Big Move, 2 Quick Wins, and any schedule warning are ready in your workspace.',
                url: '/?autostart=1',
                tag: `forma-morning-${clock.dateIso}`,
              });
              void webpush.sendNotification(entry.subscription, payload).catch((err) => {
                const statusCode = (err as { statusCode?: number }).statusCode;
                if (statusCode === 404 || statusCode === 410) {
                  const remaining = (pushSubscriptionsByUid.get(uid) || []).filter(
                    (item) => item.subscription.endpoint !== entry.subscription.endpoint
                  );
                  if (remaining.length === 0) pushSubscriptionsByUid.delete(uid);
                  else pushSubscriptionsByUid.set(uid, remaining);
                }
              });
            }
          }
        }
      })();
    }, 60_000);
  }

  httpServer.on('close', () => {
    if (pushTimer) {
      clearInterval(pushTimer);
      pushTimer = null;
    }
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`FORMA server running on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
