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

export type AiClientErrorCode =
  | 'auth_required'
  | 'rate_limited'
  | 'unavailable'
  | 'validation'
  | 'unknown';

export class AiClientError extends Error {
  code: AiClientErrorCode;
  status: number;
  constructor(message: string, code: AiClientErrorCode, status: number) {
    super(message);
    this.name = 'AiClientError';
    this.code = code;
    this.status = status;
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
  const { getCurrentAuthUser } = await import('../lib/firebaseAuth');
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
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

function classifyError(status: number, serverCode?: string): AiClientErrorCode {
  if (status === 401 || serverCode === 'auth_required') return 'auth_required';
  if (status === 429 || serverCode === 'rate_limited') return 'rate_limited';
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
    | ({ error?: string; code?: string } & Record<string, unknown>)
    | null;
  if (!res.ok || !validCheck(data)) {
    const code = classifyError(res.status, data?.code);
    const fallbackMsg =
      code === 'auth_required'
        ? 'Sign in with Google to use live FORMA AI.'
        : code === 'rate_limited'
        ? 'You have sent several requests quickly. Please pause a moment and try again.'
        : 'FORMA AI is temporarily unavailable. Your workspace is still here.';
    throw new AiClientError(
      typeof data?.error === 'string' && data.error.trim() ? data.error : fallbackMsg,
      code,
      res.status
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
): Promise<AiDiscoveryResponse> {
  return postAuthedAi<AiDiscoveryResponse>(
    '/api/ai/architect/discover',
    payload,
    (d): d is AiDiscoveryResponse =>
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
): Promise<AiEnvironmentProposal> {
  return postAuthedAi<AiEnvironmentProposal>(
    '/api/ai/architect',
    payload,
    (d): d is AiEnvironmentProposal =>
      Boolean(d && typeof d === 'object' && typeof (d as AiEnvironmentProposal).summary === 'string')
  );
}

export interface AssistRequest {
  message: string;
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
}

export async function requestFormaAssist(payload: AssistRequest): Promise<AssistResponse> {
  return postAuthedAi<AssistResponse>(
    '/api/ai/assist',
    payload,
    (d): d is AssistResponse =>
      Boolean(d && typeof d === 'object' && typeof (d as AssistResponse).reply === 'string')
  );
}
