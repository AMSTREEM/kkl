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

export interface AiHealthStatus {
  ok: boolean;
  aiConfigured: boolean;
}

export async function checkAiHealth(): Promise<AiHealthStatus> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { ok: false, aiConfigured: false };
    const data = (await res.json().catch(() => null)) as Partial<AiHealthStatus> | null;
    return { ok: Boolean(data?.ok), aiConfigured: Boolean(data?.aiConfigured) };
  } catch {
    return { ok: false, aiConfigured: false };
  }
}

export interface ArchitectDiscoveryRequest {
  messages: AiDiscoveryTurn[];
  currentCapabilities: CapabilityId[];
  currentOverviewSections: OverviewSectionId[];
}

export async function requestArchitectDiscovery(
  payload: ArchitectDiscoveryRequest
): Promise<AiDiscoveryResponse> {
  const res = await fetch('/api/ai/architect/discover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => null)) as
    | (AiDiscoveryResponse & { error?: string })
    | null;
  if (!res.ok || !data || typeof data.reply !== 'string') {
    throw new Error(data?.error || 'Could not reach FORMA AI right now. Please try again.');
  }
  return data;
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
  const res = await fetch('/api/ai/architect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => null)) as
    | (AiEnvironmentProposal & { error?: string })
    | null;
  if (!res.ok || !data || typeof data.summary !== 'string') {
    throw new Error(data?.error || 'Could not reach FORMA AI right now. Please try again.');
  }
  return data;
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
  const res = await fetch('/api/ai/assist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => null)) as
    | (AssistResponse & { error?: string })
    | null;
  if (!res.ok || !data || typeof data.reply !== 'string') {
    throw new Error(data?.error || 'Could not reach FORMA AI right now. Please try again.');
  }
  return data;
}
