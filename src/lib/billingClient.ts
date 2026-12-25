import { BillingInterval } from '../core/billingPlans';
import { getCurrentAuthUser } from './firebaseAuth';

export interface BillingConfigResponse {
  stripeConfigured: boolean;
  monthlyConfigured: boolean;
  yearlyConfigured: boolean;
  webhookConfigured: boolean;
}

export interface BillingStatusResponse {
  isPro: boolean;
  planInterval: BillingInterval | null;
  status: 'free' | 'active' | 'trialing' | 'past_due' | 'canceled';
  currentPeriodEnd: string | null;
  entitlementToken?: string;
}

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
    return { isPro: false, planInterval: null, status: 'free', currentPeriodEnd: null };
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
      return { isPro: false, planInterval: null, status: 'free', currentPeriodEnd: null };
    }
    const data = (await res.json()) as BillingStatusResponse;
    if (data.isPro && data.entitlementToken) {
      writeStoredEntitlementToken(user.uid, data.entitlementToken);
    } else if (!data.isPro && storedToken) {
      writeStoredEntitlementToken(user.uid, null);
    }
    return data;
  } catch {
    return { isPro: false, planInterval: null, status: 'free', currentPeriodEnd: null };
  }
}

export async function createStripeCheckoutSession(
  interval: BillingInterval
): Promise<{ url: string }> {
  const { idToken } = await getIdTokenOrThrow();
  const res = await fetch('/api/billing/checkout', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ interval }),
  });
  const payload = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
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
