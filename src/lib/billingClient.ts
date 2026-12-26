import { BillingInterval } from '../core/billingPlans';
import { getCurrentAuthUser } from './firebaseAuth';

export interface BillingConfigResponse {
  stripeConfigured: boolean;
  monthlyConfigured: boolean;
  yearlyConfigured: boolean;
  webhookConfigured: boolean;
}

export interface AiQuotaUsage {
  used: number;
  limit: number;
  remaining: number;
  tier: 'free' | 'pro' | 'trial';
  resetsAt: string;
}

export interface BillingStatusResponse {
  isPro: boolean;
  hasProAccess: boolean;
  trialActive: boolean;
  trialDaysRemaining: number;
  trialEndsAt: string | null;
  planInterval: BillingInterval | null;
  status: 'free' | 'active' | 'trialing' | 'past_due' | 'canceled';
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd?: boolean;
  canceledAt?: string | null;
  entitlementToken?: string;
  aiUsage?: AiQuotaUsage;
}

const DEFAULT_FREE_STATUS: BillingStatusResponse = {
  isPro: false,
  hasProAccess: false,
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

async function getIdTokenOrThrow(): Promise<{ uid: string; idToken: string }> {
  const user = getCurrentAuthUser();
  if (!user) {
    throw new Error('Sign in with Google first to manage your FORMA membership.');
  }
  const idToken = await user.getIdToken();
  return { uid: user.uid, idToken };
}

export async function fetchBillingConfig(): Promise<BillingConfigResponse> {
  try {
    const res = await fetch('/api/billing/config', { method: 'GET' });
    if (!res.ok) {
      return {
        stripeConfigured: false,
        monthlyConfigured: false,
        yearlyConfigured: false,
        webhookConfigured: false,
      };
    }
    return (await res.json()) as BillingConfigResponse;
  } catch {
    return {
      stripeConfigured: false,
      monthlyConfigured: false,
      yearlyConfigured: false,
      webhookConfigured: false,
    };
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
    const isPro = Boolean(raw.isPro);
    const trialActive = Boolean(raw.trialActive);
    const data: BillingStatusResponse = {
      isPro,
      hasProAccess: typeof raw.hasProAccess === 'boolean' ? raw.hasProAccess : isPro || trialActive,
      trialActive,
      trialDaysRemaining: typeof raw.trialDaysRemaining === 'number' ? raw.trialDaysRemaining : 0,
      trialEndsAt: typeof raw.trialEndsAt === 'string' ? raw.trialEndsAt : null,
      planInterval: raw.planInterval === 'monthly' || raw.planInterval === 'yearly' ? raw.planInterval : null,
      status: raw.status || 'free',
      currentPeriodEnd: typeof raw.currentPeriodEnd === 'string' ? raw.currentPeriodEnd : null,
      cancelAtPeriodEnd: Boolean(raw.cancelAtPeriodEnd),
      canceledAt: typeof raw.canceledAt === 'string' ? raw.canceledAt : null,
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
              tier: raw.aiUsage.tier === 'pro' || raw.aiUsage.tier === 'trial' ? raw.aiUsage.tier : 'free',
              resetsAt: typeof raw.aiUsage.resetsAt === 'string' ? raw.aiUsage.resetsAt : '',
            }
          : undefined,
    };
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
  interval: BillingInterval
): Promise<{ url: string; redirectedToPortal?: boolean }> {
  const { idToken } = await getIdTokenOrThrow();
  const res = await fetch('/api/billing/checkout', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ interval }),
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
  const payload = (await res.json().catch(() => ({}))) as BillingStatusResponse & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || 'Could not verify Stripe payment session.');
  }
  if (payload.isPro && payload.entitlementToken) {
    writeStoredEntitlementToken(uid, payload.entitlementToken);
  }
  return payload;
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
