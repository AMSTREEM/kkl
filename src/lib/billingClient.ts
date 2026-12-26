import {
  BillingInterval,
  BillingPaymentRail,
  BillingPlanId,
  computeFoundingCohortSnapshot,
  FoundingCohortSnapshot,
  PaidBillingPlanId,
} from '../core/billingPlans';
import { getCurrentAuthUser } from './firebaseAuth';

export interface BillingConfigResponse {
  stripeConfigured: boolean;
  monthlyConfigured: boolean;
  yearlyConfigured: boolean;
  operatorMonthlyConfigured: boolean;
  operatorYearlyConfigured: boolean;
  webhookConfigured: boolean;
  paystackConfigured: boolean;
  flutterwaveConfigured: boolean;
  cohort?: FoundingCohortSnapshot;
}

export const DEFAULT_BILLING_CONFIG: BillingConfigResponse = {
  stripeConfigured: false,
  monthlyConfigured: false,
  yearlyConfigured: false,
  operatorMonthlyConfigured: false,
  operatorYearlyConfigured: false,
  webhookConfigured: false,
  paystackConfigured: false,
  flutterwaveConfigured: false,
  cohort: computeFoundingCohortSnapshot(),
};

export interface PendingCheckoutIntent {
  planId: PaidBillingPlanId;
  interval: BillingInterval;
  rail: BillingPaymentRail;
  createdAt: number;
}

const PENDING_CHECKOUT_STORAGE_KEY = 'forma_pending_checkout_v1';
const PENDING_CHECKOUT_TTL_MS = 15 * 60 * 1000;

export function writePendingCheckoutIntent(intent: {
  planId: PaidBillingPlanId;
  interval: BillingInterval;
  rail?: BillingPaymentRail;
}): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: PendingCheckoutIntent = {
      planId: intent.planId === 'operator' ? 'operator' : 'pro',
      interval: intent.interval === 'yearly' ? 'yearly' : 'monthly',
      rail:
        intent.rail === 'paystack' || intent.rail === 'flutterwave'
          ? intent.rail
          : 'stripe',
      createdAt: Date.now(),
    };
    window.localStorage.setItem(PENDING_CHECKOUT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function readPendingCheckoutIntent(): PendingCheckoutIntent | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PENDING_CHECKOUT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingCheckoutIntent>;
    if (
      typeof parsed.createdAt !== 'number' ||
      Date.now() - parsed.createdAt > PENDING_CHECKOUT_TTL_MS
    ) {
      window.localStorage.removeItem(PENDING_CHECKOUT_STORAGE_KEY);
      return null;
    }
    return {
      planId: parsed.planId === 'operator' ? 'operator' : 'pro',
      interval: parsed.interval === 'yearly' ? 'yearly' : 'monthly',
      rail:
        parsed.rail === 'paystack' || parsed.rail === 'flutterwave'
          ? parsed.rail
          : 'stripe',
      createdAt: parsed.createdAt,
    };
  } catch {
    return null;
  }
}

export function clearPendingCheckoutIntent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PENDING_CHECKOUT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export interface AiQuotaUsage {
  used: number;
  limit: number;
  remaining: number;
  tier: 'free' | 'pro' | 'operator' | 'trial';
  resetsAt: string;
}

export interface BillingStatusResponse {
  isPro: boolean;
  planTier: BillingPlanId;
  hasProAccess: boolean;
  hasOperatorAccess: boolean;
  trialActive: boolean;
  trialDaysRemaining: number;
  trialEndsAt: string | null;
  planInterval: BillingInterval | null;
  status: 'free' | 'active' | 'trialing' | 'past_due' | 'canceled';
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd?: boolean;
  canceledAt?: string | null;
  paymentRail?: BillingPaymentRail;
  entitlementToken?: string;
  aiUsage?: AiQuotaUsage;
}

const DEFAULT_FREE_STATUS: BillingStatusResponse = {
  isPro: false,
  planTier: 'free',
  hasProAccess: false,
  hasOperatorAccess: false,
  trialActive: false,
  trialDaysRemaining: 0,
  trialEndsAt: null,
  planInterval: null,
  status: 'free',
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  canceledAt: null,
};

const ENTITLEMENT_STORAGE_PREFIX = 'forma_pro_entitlement_v1:';

export function readStoredEntitlementToken(uid: string): string | null {
  if (typeof window === 'undefined' || !uid || uid === 'preview') return null;
  try {
    const val = window.localStorage.getItem(`${ENTITLEMENT_STORAGE_PREFIX}${uid}`);
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

export function writeStoredEntitlementToken(uid: string, token: string | null): void {
  if (typeof window === 'undefined' || !uid || uid === 'preview') return;
  try {
    const key = `${ENTITLEMENT_STORAGE_PREFIX}${uid}`;
    if (token && token.trim()) {
      window.localStorage.setItem(key, token.trim());
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota errors
  }
}

async function getIdTokenOrThrow(): Promise<{ uid: string; idToken: string; email?: string | null }> {
  const user = getCurrentAuthUser();
  if (!user) {
    throw new Error('Sign in with Google first to manage your FORMA membership.');
  }
  const idToken = await user.getIdToken();
  return { uid: user.uid, idToken, email: user.email };
}

function normalizeBillingStatus(raw: Partial<BillingStatusResponse>): BillingStatusResponse {
  const isPro = Boolean(raw.isPro);
  const trialActive = Boolean(raw.trialActive);
  const planTier: BillingPlanId =
    raw.planTier === 'operator' ? 'operator' : raw.planTier === 'pro' || isPro ? 'pro' : 'free';
  return {
    isPro,
    planTier,
    hasProAccess: typeof raw.hasProAccess === 'boolean' ? raw.hasProAccess : isPro || trialActive,
    hasOperatorAccess:
      typeof raw.hasOperatorAccess === 'boolean'
        ? raw.hasOperatorAccess
        : isPro && planTier === 'operator',
    trialActive,
    trialDaysRemaining: typeof raw.trialDaysRemaining === 'number' ? raw.trialDaysRemaining : 0,
    trialEndsAt: typeof raw.trialEndsAt === 'string' ? raw.trialEndsAt : null,
    planInterval: raw.planInterval === 'monthly' || raw.planInterval === 'yearly' ? raw.planInterval : null,
    status: raw.status || 'free',
    currentPeriodEnd: typeof raw.currentPeriodEnd === 'string' ? raw.currentPeriodEnd : null,
    cancelAtPeriodEnd: Boolean(raw.cancelAtPeriodEnd),
    canceledAt: typeof raw.canceledAt === 'string' ? raw.canceledAt : null,
    paymentRail:
      raw.paymentRail === 'paystack' || raw.paymentRail === 'flutterwave'
        ? raw.paymentRail
        : 'stripe',
    entitlementToken: typeof raw.entitlementToken === 'string' ? raw.entitlementToken : undefined,
    aiUsage:
      raw.aiUsage &&
      typeof raw.aiUsage === 'object' &&
      typeof raw.aiUsage.used === 'number' &&
      typeof raw.aiUsage.limit === 'number'
        ? {
            used: raw.aiUsage.used,
            limit: raw.aiUsage.limit,
            remaining:
              typeof raw.aiUsage.remaining === 'number'
                ? raw.aiUsage.remaining
                : Math.max(0, raw.aiUsage.limit - raw.aiUsage.used),
            tier:
              raw.aiUsage.tier === 'operator' ||
              raw.aiUsage.tier === 'pro' ||
              raw.aiUsage.tier === 'trial'
                ? raw.aiUsage.tier
                : 'free',
            resetsAt: typeof raw.aiUsage.resetsAt === 'string' ? raw.aiUsage.resetsAt : '',
          }
        : undefined,
  };
}

export async function fetchBillingConfig(): Promise<BillingConfigResponse> {
  try {
    const res = await fetch('/api/billing/config', { method: 'GET' });
    if (!res.ok) {
      return DEFAULT_BILLING_CONFIG;
    }
    const raw = (await res.json()) as BillingConfigResponse;
    return {
      ...DEFAULT_BILLING_CONFIG,
      ...raw,
      cohort: raw.cohort ?? computeFoundingCohortSnapshot(),
    };
  } catch {
    return DEFAULT_BILLING_CONFIG;
  }
}

export async function fetchBillingStatus(): Promise<BillingStatusResponse> {
  const user = getCurrentAuthUser();
  if (!user) {
    return DEFAULT_FREE_STATUS;
  }
  try {
    const idToken = await user.getIdToken();
    const storedToken = readStoredEntitlementToken(user.uid);
    const res = await fetch('/api/billing/status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        entitlementToken: storedToken || undefined,
      }),
    });
    if (!res.ok) {
      return DEFAULT_FREE_STATUS;
    }
    const raw = (await res.json()) as Partial<BillingStatusResponse>;
    const data = normalizeBillingStatus(raw);
    if (data.isPro && data.entitlementToken) {
      writeStoredEntitlementToken(user.uid, data.entitlementToken);
    } else if (!data.isPro && data.status !== 'past_due' && data.status !== 'canceled' && storedToken) {
      writeStoredEntitlementToken(user.uid, null);
    }
    return data;
  } catch {
    return DEFAULT_FREE_STATUS;
  }
}

export async function createStripeCheckoutSession(
  interval: BillingInterval,
  planId: PaidBillingPlanId = 'pro'
): Promise<{ url: string; redirectedToPortal?: boolean }> {
  const { idToken } = await getIdTokenOrThrow();
  const res = await fetch('/api/billing/checkout', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ interval, planId }),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    url?: string;
    portalUrl?: string;
    error?: string;
  };
  if (payload.portalUrl && payload.portalUrl.startsWith('https://')) {
    return { url: payload.portalUrl, redirectedToPortal: true };
  }
  if (!res.ok || !payload.url || !payload.url.startsWith('https://')) {
    throw new Error(payload.error || 'Could not start Stripe Checkout.');
  }
  return { url: payload.url };
}

export async function createRegionalCheckoutSession(
  rail: 'paystack' | 'flutterwave',
  interval: BillingInterval,
  planId: PaidBillingPlanId = 'pro'
): Promise<{ url: string }> {
  const { idToken, email } = await getIdTokenOrThrow();
  const endpoint =
    rail === 'paystack' ? '/api/billing/paystack/initialize' : '/api/billing/flutterwave/initialize';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ interval, planId, email }),
  });
  const payload = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !payload.url || !payload.url.startsWith('https://')) {
    throw new Error(
      payload.error || `Could not initialize ${rail === 'paystack' ? 'Paystack' : 'Flutterwave'} checkout.`
    );
  }
  return { url: payload.url };
}

export async function startDirectCheckout(opts: {
  planId: PaidBillingPlanId;
  interval: BillingInterval;
  rail?: BillingPaymentRail;
}): Promise<{ url: string; redirectedToPortal?: boolean }> {
  const rail = opts.rail === 'paystack' || opts.rail === 'flutterwave' ? opts.rail : 'stripe';
  if (rail === 'stripe') {
    return createStripeCheckoutSession(opts.interval, opts.planId);
  }
  return createRegionalCheckoutSession(rail, opts.interval, opts.planId);
}

export async function verifyStripeCheckoutSession(
  sessionId: string
): Promise<BillingStatusResponse> {
  const { uid, idToken } = await getIdTokenOrThrow();
  const res = await fetch('/api/billing/verify-session', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ sessionId }),
  });
  const payload = (await res.json().catch(() => ({}))) as Partial<BillingStatusResponse> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(payload.error || 'Could not verify Stripe payment session.');
  }
  const normalized = normalizeBillingStatus(payload);
  if (normalized.isPro && normalized.entitlementToken) {
    writeStoredEntitlementToken(uid, normalized.entitlementToken);
  }
  return normalized;
}

export async function verifyRegionalPaymentSession(input: {
  rail: 'paystack' | 'flutterwave';
  reference?: string;
  transactionId?: string;
}): Promise<BillingStatusResponse> {
  const { uid, idToken } = await getIdTokenOrThrow();
  const endpoint =
    input.rail === 'paystack' ? '/api/billing/paystack/verify' : '/api/billing/flutterwave/verify';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      reference: input.reference,
      transactionId: input.transactionId,
    }),
  });
  const payload = (await res.json().catch(() => ({}))) as Partial<BillingStatusResponse> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(payload.error || 'Could not verify payment status.');
  }
  const normalized = normalizeBillingStatus(payload);
  if (normalized.isPro && normalized.entitlementToken) {
    writeStoredEntitlementToken(uid, normalized.entitlementToken);
  }
  return normalized;
}

export async function createStripeBillingPortalSession(): Promise<{ url: string }> {
  const { idToken } = await getIdTokenOrThrow();
  const res = await fetch('/api/billing/portal', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({}),
  });
  const payload = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !payload.url || !payload.url.startsWith('https://')) {
    throw new Error(payload.error || 'Could not open billing management portal.');
  }
  return { url: payload.url };
}
