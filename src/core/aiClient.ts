import {
  AiDiscoveryResponse,
  AiDiscoveryTurn,
  AiEnvironmentProposal,
  AiProposedAction,
  CapabilityId,
  OverviewSectionId,
  PrimaryDestination,
  WorkspaceView,
} from '../types/os';
import type { IntelligenceEngineId } from './billingPlans';
import type { AiQuotaUsage } from '../lib/billingClient';

export type AiClientErrorCode =
  | 'auth_required'
  | 'pro_required'
  | 'rate_limited'
  | 'unavailable'
  | 'validation'
  | 'unknown';

export class AiClientError extends Error {
  code: AiClientErrorCode;
  status: number;
  serverCode?: string;
  aiUsage?: AiQuotaUsage;
  constructor(
    message: string,
    code: AiClientErrorCode,
    status: number,
    serverCode?: string,
    aiUsage?: AiQuotaUsage
  ) {
    super(message);
    this.name = 'AiClientError';
    this.code = code;
    this.status = status;
    this.serverCode = serverCode;
    this.aiUsage = aiUsage;
  }
}

export interface AiHealthStatus {
  ok: boolean;
  aiConfigured: boolean;
  requiresAuth: boolean;
}

export async function checkAiHealth(): Promise<AiHealthStatus> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { ok: false, aiConfigured: false, requiresAuth: true };
    const data = (await res.json().catch(() => null)) as Partial<AiHealthStatus> | null;
    return {
      ok: Boolean(data?.ok),
      aiConfigured: Boolean(data?.aiConfigured),
      requiresAuth: data?.requiresAuth !== false,
    };
  } catch {
    return { ok: false, aiConfigured: false, requiresAuth: true };
  }
}

async function buildAuthHeaders(): Promise<Record<string, string>> {
  const [{ getCurrentAuthUser }, { readStoredEntitlementToken }] = await Promise.all([
    import('../lib/firebaseAuth'),
    import('../lib/billingClient'),
  ]);
  const user = getCurrentAuthUser();
  if (!user) {
    throw new AiClientError(
      'Sign in with Google to use live FORMA AI. Your workspace stays available without AI.',
      'auth_required',
      401
    );
  }
  let token: string;
  try {
    token = await user.getIdToken();
  } catch {
    throw new AiClientError(
      'Your sign-in session needs to be refreshed. Please sign in again to continue.',
      'auth_required',
      401
    );
  }
  const entToken = readStoredEntitlementToken(user.uid);
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
    ...(entToken ? { 'x-forma-entitlement': entToken } : {}),
  };
}

function classifyError(status: number, serverCode?: string): AiClientErrorCode {
  if (status === 401 || serverCode === 'auth_required') return 'auth_required';
  if (
    status === 402 ||
    serverCode === 'pro_required' ||
    serverCode === 'pro_engine_required' ||
    serverCode === 'free_quota_exceeded'
  ) {
    return 'pro_required';
  }
  if (status === 429 || serverCode === 'rate_limited' || serverCode === 'pro_quota_exceeded') {
    return 'rate_limited';
  }
  if (status === 503 || status === 502 || status === 403) return 'unavailable';
  if (status === 400) return 'validation';
  return 'unknown';
}

async function postAuthedAi<T>(url: string, payload: unknown, validCheck: (d: unknown) => d is T): Promise<T> {
  const headers = await buildAuthHeaders();
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  } catch {
    throw new AiClientError(
      'FORMA AI is temporarily unreachable. Your workspace is still here.',
      'unavailable',
      503
    );
  }
  const data = (await res.json().catch(() => null)) as
    | ({ error?: string; code?: string; aiUsage?: AiQuotaUsage } & Record<string, unknown>)
    | null;
  if (!res.ok || !validCheck(data)) {
    const code = classifyError(res.status, data?.code);
    const fallbackMsg =
      code === 'auth_required'
        ? 'Sign in with Google to use live FORMA AI.'
        : code === 'pro_required'
        ? 'Upgrade to FORMA Pro ($2/mo or $19.99/yr) to unlock all 8 Intelligence Engines and 250 monthly runs.'
        : code === 'rate_limited'
        ? 'You have sent several requests quickly. Please pause a moment and try again.'
        : 'FORMA AI is temporarily unavailable. Your workspace is still here.';
    throw new AiClientError(
      typeof data?.error === 'string' && data.error.trim() ? data.error : fallbackMsg,
      code,
      res.status,
      typeof data?.code === 'string' ? data.code : undefined,
      data?.aiUsage
    );
  }
  return data;
}

export interface ArchitectDiscoveryRequest {
  messages: AiDiscoveryTurn[];
  currentCapabilities: CapabilityId[];
  currentOverviewSections: OverviewSectionId[];
}

export async function requestArchitectDiscovery(
  payload: ArchitectDiscoveryRequest
): Promise<AiDiscoveryResponse & { usage?: AiQuotaUsage }> {
  return postAuthedAi<AiDiscoveryResponse & { usage?: AiQuotaUsage }>(
    '/api/ai/architect/discover',
    payload,
    (d): d is AiDiscoveryResponse & { usage?: AiQuotaUsage } =>
      Boolean(d && typeof d === 'object' && typeof (d as AiDiscoveryResponse).reply === 'string')
  );
}

export interface ArchitectRequest {
  mode: 'discover' | 'customise';
  prompt?: string;
  understandingSummary?: string;
  messages?: AiDiscoveryTurn[];
  answers?: {
    everydayLife?: string;
    achievements?: string;
    responsibilities?: string;
    improveAreas?: string;
    struggles?: string;
    helpWith?: string;
    roles?: string;
    priorities?: string;
    friction?: string;
    areas?: string;
  };
  currentCapabilities: CapabilityId[];
  currentOverviewSections: OverviewSectionId[];
}

export async function requestEnvironmentArchitecture(
  payload: ArchitectRequest
): Promise<AiEnvironmentProposal & { usage?: AiQuotaUsage }> {
  return postAuthedAi<AiEnvironmentProposal & { usage?: AiQuotaUsage }>(
    '/api/ai/architect',
    payload,
    (d): d is AiEnvironmentProposal & { usage?: AiQuotaUsage } =>
      Boolean(d && typeof d === 'object' && typeof (d as AiEnvironmentProposal).summary === 'string')
  );
}

export interface AssistRequest {
  message: string;
  engine?: IntelligenceEngineId;
  destination: PrimaryDestination;
  activeView: WorkspaceView;
  enabledCapabilities: CapabilityId[];
  contextSummary: string;
  history?: AiDiscoveryTurn[];
}

export interface AssistResponse {
  reply: string;
  planSummary?: string;
  actions: AiProposedAction[];
  engine?: IntelligenceEngineId;
  cached?: boolean;
  usage?: AiQuotaUsage;
}

export async function requestFormaAssist(payload: AssistRequest): Promise<AssistResponse> {
  return postAuthedAi<AssistResponse>(
    '/api/ai/assist',
    payload,
    (d): d is AssistResponse =>
      Boolean(d && typeof d === 'object' && typeof (d as AssistResponse).reply === 'string')
  );
}
