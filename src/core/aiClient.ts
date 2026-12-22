import {
  AiEnvironmentProposal,
  AiProposedAction,
  CapabilityId,
  OverviewSectionId,
  PrimaryDestination,
  WorkspaceView,
} from '../types/os';

export interface ArchitectRequest {
  mode: 'discover' | 'customise';
  prompt?: string;
  answers?: {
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
}

export interface AssistResponse {
  reply: string;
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
