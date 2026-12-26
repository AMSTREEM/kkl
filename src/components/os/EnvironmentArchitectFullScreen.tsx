import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckSquare,
  Clock,
  Feather,
  Inbox,
  Loader2,
  Pencil,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BottleneckId,
  CapabilityId,
  CheckInMomentId,
  EnergyWindowId,
  EnvironmentConfig,
  FeedbackTone,
  FocusTagId,
  LifeAreaConfigs,
  LifeAreaId,
  OverviewSectionId,
  PrimaryDestination,
  UserLifeProfile,
} from '../../types/os';
import { CAPABILITY_CATALOG, OVERVIEW_SECTION_CATALOG } from '../../core/environment';
import {
  BOTTLENECK_OPTIONS,
  buildBranchingQuestions,
  buildSeededTemplates,
  CHECK_IN_OPTIONS,
  defaultUserLifeProfile,
  deriveEnvironmentFromLifeProfile,
  ENERGY_WINDOW_OPTIONS,
  getAreaMeta,
  getSecondaryModules,
  LIFE_AREA_CATALOG,
  PRIMARY_FOCUS_TAG_CATALOG,
  sanitizeUserLifeProfile,
} from '../../core/lifeProfile';
import { FEEDBACK_TONE_OPTIONS } from '../../core/feedback';
import {
  clearLandingSeed,
  LandingSeed,
  readLandingSeed,
} from '../../lib/osLocalStore';
import {
  BLUEPRINT_SPRING,
  MOTION_EASE,
  playTactileClick,
  useDocumentScrollLock,
} from '../MotionPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { cn } from '../../lib/utils';

export interface ApplyEnvironmentPatch {
  enableCapabilities?: CapabilityId[];
  disableCapabilities?: CapabilityId[];
  overviewSections?: OverviewSectionId[];
  defaultDestination?: PrimaryDestination;
  pace?: 'simple' | 'full';
  feedbackTone?: FeedbackTone;
  summary?: string;
  understandingSummary?: string;
  suggestedWorkflows?: string[];
  userLifeProfile?: UserLifeProfile;
  markArchitectCompleted?: boolean;
  seedStarterItems?: boolean;
}

export interface EnvironmentArchitectFullScreenProps {
  open: boolean;
  enteredFromPortal?: boolean;
  onClose: () => void;
  onSkip?: () => void;
  onEnterDestination?: (dest: PrimaryDestination) => void;
  onStartTour?: () => void;
  onOpenAiRefine?: () => void;
  config: EnvironmentConfig;
  initialMode?: 'discover' | 'customise';
  isAuthenticated?: boolean;
  hasProAccess?: boolean;
  onOpenBilling?: () => void;
  onOpenAuth?: () => void;
  onApplyEnvironment: (patch: ApplyEnvironmentPatch) => Promise<boolean>;
  onCaptureSuggested?: (title: string) => Promise<boolean>;
}

type StepNumber = 1 | 2 | 3 | 4 | 5 | 6;
type FlowPhase = 'interview' | 'building' | 'welcome';

const STEP_LABELS: Record<StepNumber, string> = {
  1: 'Life areas',
  2: 'Season focus',
  3: 'Tailored details',
  4: 'Real friction',
  5: 'Daily rhythm',
  6: 'Live preview',
};

const AREA_ICON: Record<LifeAreaId, React.ComponentType<{ className?: string }>> = {
  habits_health: Activity,
  work_projects: CheckSquare,
  creative: Feather,
  people_contacts: Users,
  reflection: BookOpen,
  quick_capture: Inbox,
};

const BUILD_STEPS = [
  'Pinning your primary daily destinations',
  'Shaping your calm Overview and priority cap',
  'Preparing starter items from your answers',
  'Saving your personal environment',
];

const ENERGY_SHORT_LABEL: Record<EnergyWindowId, string> = {
  early_morning: 'Early morning',
  afternoon: 'Afternoon',
  late_night: 'Late night',
};

const ENERGY_ARC_DASH: Record<EnergyWindowId, string> = {
  early_morning: '92 260',
  afternoon: '92 260',
  late_night: '92 260',
};

const ENERGY_ARC_OFFSET: Record<EnergyWindowId, number> = {
  early_morning: 0,
  afternoon: -94,
  late_night: -188,
};

const CHECKIN_NODES: ReadonlyArray<{
  id: CheckInMomentId;
  label: string;
  cx: number;
  cy: number;
}> = [
  { id: 'morning', label: 'Morning', cx: 34, cy: 62 },
  { id: 'midday', label: 'Midday', cx: 140, cy: 18 },
  { id: 'evening', label: 'Evening', cx: 246, cy: 62 },
];

type StarterPreviewList = ReturnType<typeof buildSeededTemplates>;
type SecondaryModuleList = ReturnType<typeof getSecondaryModules>;

interface WorkspaceBlueprintPanelProps {
  draft: UserLifeProfile;
  dailyItemCap: number;
  secondaryModules: SecondaryModuleList;
  starterPreview: StarterPreviewList;
  newStarterCount: number;
  existingSeedSet: Set<string>;
  reducedMotion: boolean;
}

/**
 * Right-pane architectural workspace blueprint (strictly non-scrolling).
 * Live-assembles pinned slots, the All Modules tray, rhythm timeline arc,
 * and starter items as the user configures their environment.
 */
function WorkspaceBlueprintPanel({
  draft,
  dailyItemCap,
  secondaryModules,
  starterPreview,
  newStarterCount,
  existingSeedSet,
  reducedMotion,
}: WorkspaceBlueprintPanelProps) {
  const pinnedIds =
    draft.primaryAreas.length > 0
      ? draft.primaryAreas.slice(0, 2)
      : draft.selectedAreas.slice(0, 2);

  const pinnedSlots: Array<{ key: string; label: string; locked?: boolean; icon?: React.ComponentType<{ className?: string }> }> = [
    { key: 'overview', label: 'Overview', locked: true },
    ...pinnedIds.map((id) => ({
      key: id,
      label: getAreaMeta(id).label,
      icon: AREA_ICON[id],
    })),
  ];

  const emptySlotCount = Math.max(0, 3 - pinnedSlots.length);

  const unpinnedSelected = draft.selectedAreas.filter((id) => !pinnedIds.includes(id));
  const trayLabels = [
    ...unpinnedSelected.map((id) => getAreaMeta(id).label),
    ...secondaryModules.map((m) => m.label),
  ].filter((label, idx, arr) => arr.indexOf(label) === idx);

  const energy = draft.rhythm.energyWindow;
  const visibleStarters = starterPreview.slice(0, 4);
  const extraStarterCount = Math.max(0, starterPreview.length - visibleStarters.length);
  const springTransition = reducedMotion ? { duration: 0 } : BLUEPRINT_SPRING;

  return (
    <div className="w-full max-w-[420px] rounded-[28px] border border-rule bg-canvas/92 p-5 xl:p-6 space-y-5 shadow-[0_24px_60px_-42px_rgba(0,0,0,0.45)]">
      {/* Blueprint header */}
      <div className="flex items-center justify-between gap-3 border-b border-rule pb-3.5">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted">
            Live blueprint
          </p>
          <p className="font-display text-sm font-semibold tracking-[-0.02em] text-ink mt-0.5 truncate">
            {draft.selectedAreas.length === 0
              ? 'Awaiting your first area'
              : `${draft.selectedAreas.length} active area${draft.selectedAreas.length === 1 ? '' : 's'}${
                  draft.focusTags.length > 0 ? ` · ${draft.focusTags.length} tag${draft.focusTags.length === 1 ? '' : 's'}` : ''
                }`}
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-rule bg-surface px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ink tabular-nums">
          Top {dailyItemCap}
        </span>
      </div>

      {/* Pinned navigation slots */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-muted">
            Pinned bar
          </p>
          <span className="font-mono text-[9px] text-ink-muted tabular-nums">
            {String(pinnedSlots.length).padStart(2, '0')} / 03
          </span>
        </div>
        <div className="space-y-1.5">
          <AnimatePresence initial={false} mode="popLayout">
            {pinnedSlots.map((slot, idx) => {
              const Icon = slot.icon;
              return (
                <motion.div
                  key={slot.key}
                  initial={reducedMotion ? false : { opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
                  transition={springTransition}
                  className={cn(
                    'h-10 rounded-xl border px-3 flex items-center justify-between gap-2.5',
                    slot.locked
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink border-rule-strong'
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        'font-mono text-[9px] tabular-nums shrink-0',
                        slot.locked ? 'opacity-70' : 'text-ink-muted'
                      )}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {Icon && <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />}
                    <span className="text-xs font-medium truncate">{slot.label}</span>
                  </div>
                  <span
                    className={cn(
                      'font-mono text-[9px] uppercase tracking-[0.1em] shrink-0',
                      slot.locked ? 'opacity-75' : 'text-ink-muted'
                    )}
                  >
                    {slot.locked ? 'Home' : 'Pinned'}
                  </span>
                </motion.div>
              );
            })}
          </AnimatePresence>
          {Array.from({ length: emptySlotCount }).map((_, idx) => (
            <div
              key={`empty-slot-${idx}`}
              className="h-10 rounded-xl border border-dashed border-rule px-3 flex items-center justify-between text-[11px] text-ink-muted"
            >
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-[9px] tabular-nums opacity-60">
                  {String(pinnedSlots.length + idx + 1).padStart(2, '0')}
                </span>
                <span>Open slot</span>
              </div>
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] opacity-55">
                —
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* All Modules recessed tray */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-muted">
            All Modules tray
          </p>
          <span className="font-mono text-[9px] text-ink-muted tabular-nums">
            {String(trayLabels.length).padStart(2, '0')}
          </span>
        </div>
        <div className="rounded-xl bg-surface/80 border border-rule px-2.5 py-2 min-h-[42px] flex flex-wrap gap-1.5 items-center">
          {trayLabels.length === 0 ? (
            <span className="text-[11px] text-ink-muted px-1">
              Unpinned modules stay tucked here
            </span>
          ) : (
            trayLabels.slice(0, 6).map((label) => (
              <motion.span
                key={label}
                initial={reducedMotion ? false : { opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={springTransition}
                className="px-2 py-0.5 rounded-md border border-rule bg-canvas text-[10px] font-medium text-ink-secondary truncate max-w-[140px]"
              >
                {label}
              </motion.span>
            ))
          )}
          {trayLabels.length > 6 && (
            <span className="px-1.5 font-mono text-[9px] text-ink-muted tabular-nums">
              +{trayLabels.length - 6}
            </span>
          )}
        </div>
      </div>

      {/* Daily rhythm timeline arc */}
      <div className="space-y-2 border-t border-rule pt-4">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-muted">
            Daily rhythm arc
          </p>
          <span className="font-mono text-[10px] text-ink tabular-nums">
            {energy ? `${ENERGY_SHORT_LABEL[energy]} peak` : 'Flexible rhythm'}
          </span>
        </div>
        <div className="rounded-xl border border-rule bg-surface/60 px-3 pt-2.5 pb-2">
          <svg
            viewBox="0 0 280 78"
            className="w-full h-[64px] overflow-visible"
            aria-hidden="true"
          >
            {/* Base arc */}
            <path
              d="M 34 62 Q 140 -14 246 62"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="text-rule-strong"
            />
            {/* Illuminated peak window segment */}
            {energy && (
              <motion.path
                d="M 34 62 Q 140 -14 246 62"
                fill="none"
                stroke="currentColor"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={ENERGY_ARC_DASH[energy]}
                animate={{ strokeDashoffset: ENERGY_ARC_OFFSET[energy] }}
                transition={reducedMotion ? { duration: 0 } : { duration: 0.24, ease: MOTION_EASE }}
                className="text-accent"
              />
            )}
            {/* Check-in nodes */}
            {CHECKIN_NODES.map((node) => {
              const active = draft.rhythm.checkInMoments.includes(node.id);
              return (
                <g key={node.id}>
                  <motion.circle
                    cx={node.cx}
                    cy={node.cy}
                    r={active ? 6.5 : 4.5}
                    animate={{ scale: active ? 1 : 0.9, opacity: active ? 1 : 0.45 }}
                    transition={springTransition}
                    style={{ transformOrigin: `${node.cx}px ${node.cy}px` }}
                    className={cn(
                      active
                        ? 'fill-accent stroke-canvas'
                        : 'fill-canvas stroke-rule-strong'
                    )}
                    strokeWidth={active ? 2 : 1.5}
                  />
                  <text
                    x={node.cx}
                    y={node.cy + (node.id === 'midday' ? 18 : 14)}
                    textAnchor="middle"
                    className={cn(
                      'font-mono text-[9px] uppercase tracking-[0.08em]',
                      active ? 'fill-ink' : 'fill-ink-muted'
                    )}
                  >
                    {node.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Starter items preview */}
      <div className="space-y-2 border-t border-rule pt-4">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-muted">
            Starter items
          </p>
          <span className="font-mono text-[9px] text-ink-muted tabular-nums">
            {newStarterCount} new
          </span>
        </div>
        {visibleStarters.length === 0 ? (
          <div className="rounded-xl border border-dashed border-rule px-3 py-2.5 text-[11px] text-ink-muted">
            Clean slate — items appear as you tailor areas
          </div>
        ) : (
          <ul className="space-y-1.5">
            {visibleStarters.map((item) => {
              const alreadyAdded = existingSeedSet.has(item.key);
              return (
                <motion.li
                  key={item.key}
                  initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={springTransition}
                  className="rounded-lg border border-rule bg-surface px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                >
                  <span className="truncate font-medium text-ink">{item.title}</span>
                  <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted shrink-0">
                    {alreadyAdded ? 'Added' : item.kind}
                  </span>
                </motion.li>
              );
            })}
            {extraStarterCount > 0 && (
              <li className="px-1 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted tabular-nums">
                +{extraStarterCount} more queued
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}

function createInitialDraft(
  config: EnvironmentConfig,
  seed: LandingSeed | null
): UserLifeProfile {
  const existing = sanitizeUserLifeProfile(config.userLifeProfile);
  const base: UserLifeProfile = existing
    ? {
        ...existing,
        selectedAreas: [...existing.selectedAreas],
        primaryAreas: [...existing.primaryAreas],
        focusTags: [...existing.focusTags],
        areaConfigs: { ...existing.areaConfigs },
        rhythm: {
          checkInMoments: [...existing.rhythm.checkInMoments],
          energyWindow: existing.rhythm.energyWindow,
        },
        seededTemplates: [...existing.seededTemplates],
      }
    : defaultUserLifeProfile();

  if (!config.architectCompleted && seed) {
    if (seed.bottleneck) {
      base.bottleneck = seed.bottleneck;
    }
    if (seed.energyWindow) {
      base.rhythm = {
        ...base.rhythm,
        energyWindow: seed.energyWindow,
      };
    }
  }
  return base;
}

export function EnvironmentArchitectFullScreen({
  open,
  enteredFromPortal = false,
  onClose,
  onSkip,
  onEnterDestination,
  onStartTour,
  onOpenAiRefine,
  config,
  initialMode = 'discover',
  isAuthenticated = false,
  hasProAccess = true,
  onOpenBilling,
  onApplyEnvironment,
}: EnvironmentArchitectFullScreenProps) {
  const [introSeed] = useState<LandingSeed | null>(() =>
    !config.architectCompleted ? readLandingSeed() : null
  );
  const [overrideEditIntro, setOverrideEditIntro] = useState(false);
  const [draft, setDraft] = useState<UserLifeProfile>(() =>
    createInitialDraft(config, introSeed)
  );
  const [tone, setTone] = useState<FeedbackTone>(config.feedbackTone || 'gentle');
  const [step, setStep] = useState<StepNumber>(() =>
    initialMode === 'customise' && config.userLifeProfile?.selectedAreas.length ? 6 : 1
  );
  const [branchIdx, setBranchIdx] = useState(0);
  const [phase, setPhase] = useState<FlowPhase>('interview');
  const [buildStepIdx, setBuildStepIdx] = useState(0);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [seededCount, setSeededCount] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const reducedMotion = Boolean(useReducedMotion());

  useDocumentScrollLock(open);

  const tick = () => {
    if (soundEnabled) playTactileClick();
  };

  const hasSeedBottleneck = Boolean(!config.architectCompleted && introSeed?.bottleneck);
  const hasSeedEnergy = Boolean(!config.architectCompleted && introSeed?.energyWindow);
  const seedTaskText = !config.architectCompleted ? introSeed?.customTaskText?.trim() || '' : '';
  const introActive = hasSeedBottleneck || hasSeedEnergy || Boolean(seedTaskText);
  const skipStep4 = hasSeedBottleneck && !overrideEditIntro;
  const skipStep5 = hasSeedEnergy && !overrideEditIntro;

  const introSummaryParts = useMemo(() => {
    const parts: string[] = [];
    if (hasSeedBottleneck) {
      const label = BOTTLENECK_OPTIONS.find((o) => o.id === draft.bottleneck)?.label;
      if (label) parts.push(label);
    }
    if (hasSeedEnergy) {
      const label = ENERGY_WINDOW_OPTIONS.find((o) => o.id === draft.rhythm.energyWindow)?.label;
      if (label) parts.push(label);
    }
    if (seedTaskText) {
      parts.push(`Task: ${seedTaskText}`);
    }
    return parts;
  }, [hasSeedBottleneck, hasSeedEnergy, seedTaskText, draft.bottleneck, draft.rhythm.energyWindow]);

  const mountedRef = useRef(true);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase !== 'building') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, phase, onClose]);

  const branchQuestions = useMemo(
    () => buildBranchingQuestions({ selectedAreas: draft.selectedAreas, focusTags: draft.focusTags }),
    [draft.selectedAreas, draft.focusTags]
  );

  const safeBranchIdx = Math.max(0, Math.min(Math.max(0, branchQuestions.length - 1), branchIdx));
  const activeBranch = branchQuestions[safeBranchIdx];

  const derivedPlan = useMemo(
    () => deriveEnvironmentFromLifeProfile(draft, { enabledCapabilities: config.enabledCapabilities, feedbackTone: tone }),
    [draft, config.enabledCapabilities, tone]
  );

  const starterPreview = useMemo(() => buildSeededTemplates(draft), [draft]);
  const existingSeedSet = useMemo(() => new Set(draft.seededTemplates), [draft.seededTemplates]);
  const newStarterCount = starterPreview.filter((i) => !existingSeedSet.has(i.key)).length;
  const secondaryModules = useMemo(() => getSecondaryModules(draft), [draft]);

  const visibleSteps = useMemo<StepNumber[]>(() => {
    const list: StepNumber[] = [1, 2, 3];
    if (!skipStep4) list.push(4);
    if (!skipStep5) list.push(5);
    list.push(6);
    return list;
  }, [skipStep4, skipStep5]);

  const canBuildNow = draft.selectedAreas.length > 0 && step >= 2;
  const progressPercent = useMemo(() => {
    if (phase === 'building' || phase === 'welcome') return 100;
    const total = visibleSteps.length;
    const pos = Math.max(0, visibleSteps.indexOf(step));
    if (step === 3 && branchQuestions.length > 0) {
      const sub = (safeBranchIdx + 1) / branchQuestions.length;
      return Math.round(((pos + sub) / total) * 100);
    }
    return Math.round(((pos + 1) / total) * 100);
  }, [phase, visibleSteps, step, safeBranchIdx, branchQuestions.length]);

  const toggleArea = (areaId: LifeAreaId) => {
    tick();
    setDraft((prev) => {
      const has = prev.selectedAreas.includes(areaId);
      const selectedAreas = has
        ? prev.selectedAreas.filter((id) => id !== areaId)
        : [...prev.selectedAreas, areaId];
      const primaryAreas = prev.primaryAreas.filter((id) => selectedAreas.includes(id));
      return { ...prev, selectedAreas, primaryAreas };
    });
  };

  const toggleFocusTag = (tagId: FocusTagId) => {
    tick();
    setDraft((prev) => {
      const has = prev.focusTags.includes(tagId);
      const focusTags = has
        ? prev.focusTags.filter((id) => id !== tagId)
        : [...prev.focusTags, tagId];
      return { ...prev, focusTags };
    });
  };

  const togglePrimaryArea = (areaId: LifeAreaId) => {
    tick();
    setDraft((prev) => {
      if (!prev.selectedAreas.includes(areaId)) return prev;
      const has = prev.primaryAreas.includes(areaId);
      if (has) {
        return { ...prev, primaryAreas: prev.primaryAreas.filter((id) => id !== areaId) };
      }
      if (prev.primaryAreas.length >= 2) {
        return { ...prev, primaryAreas: [prev.primaryAreas[1], areaId] };
      }
      return { ...prev, primaryAreas: [...prev.primaryAreas, areaId] };
    });
  };

  const setBranchValue = (field: keyof LifeAreaConfigs, value: string, kind: 'multi' | 'single') => {
    tick();
    setDraft((prev) => {
      const nextCfg = { ...prev.areaConfigs } as Record<string, unknown>;
      if (kind === 'multi') {
        const curr = Array.isArray(nextCfg[field]) ? (nextCfg[field] as string[]) : [];
        nextCfg[field] = curr.includes(value)
          ? curr.filter((v) => v !== value)
          : [...curr, value];
      } else {
        nextCfg[field] = value;
      }
      return { ...prev, areaConfigs: nextCfg as LifeAreaConfigs };
    });
  };

  const setBranchCustom = (field: keyof LifeAreaConfigs, value: string) => {
    setDraft((prev) => ({
      ...prev,
      areaConfigs: {
        ...prev.areaConfigs,
        [field]: value,
      },
    }));
  };

  const toggleCheckInMoment = (moment: CheckInMomentId) => {
    tick();
    setDraft((prev) => {
      const curr = prev.rhythm.checkInMoments;
      const next = curr.includes(moment)
        ? curr.filter((m) => m !== moment)
        : [...curr, moment];
      return { ...prev, rhythm: { ...prev.rhythm, checkInMoments: next } };
    });
  };

  const setEnergyWindow = (energyWindow: EnergyWindowId) => {
    tick();
    setDraft((prev) => ({ ...prev, rhythm: { ...prev.rhythm, energyWindow } }));
  };

  const setBottleneck = (bottleneck: BottleneckId) => {
    tick();
    setDraft((prev) => ({ ...prev, bottleneck }));
  };

  const goBack = () => {
    if (step === 3 && safeBranchIdx > 0) {
      setBranchIdx(safeBranchIdx - 1);
      return;
    }
    if (step === 3) {
      setStep(2);
      return;
    }
    const idx = visibleSteps.indexOf(step);
    if (idx > 0) {
      const prevStep = visibleSteps[idx - 1];
      if (prevStep === 3 && branchQuestions.length === 0) {
        setStep(2);
        return;
      }
      if (prevStep === 3 && branchQuestions.length > 0) {
        setBranchIdx(branchQuestions.length - 1);
      }
      setStep(prevStep);
    }
  };

  const goNext = () => {
    if (step === 1) {
      if (draft.selectedAreas.length === 0) return;
      // Pre-select up to 2 primary areas automatically only if user hasn't picked yet
      setDraft((prev) => {
        if (prev.primaryAreas.length > 0) return prev;
        return { ...prev, primaryAreas: prev.selectedAreas.slice(0, 2) };
      });
      setStep(2);
      return;
    }
    if (step === 3 && safeBranchIdx < branchQuestions.length - 1) {
      setBranchIdx(safeBranchIdx + 1);
      return;
    }
    const idx = visibleSteps.indexOf(step);
    if (idx >= 0 && idx < visibleSteps.length - 1) {
      const nextStep = visibleSteps[idx + 1];
      if (nextStep === 3 && branchQuestions.length === 0) {
        setStep(visibleSteps[idx + 2] ?? 6);
        return;
      }
      if (nextStep === 3) {
        setBranchIdx(0);
      }
      setStep(nextStep);
    }
  };

  const handleEditIntroAnswers = () => {
    setOverrideEditIntro(true);
    setStep(hasSeedBottleneck ? 4 : 5);
  };

  const handleBuildNow = async () => {
    if (draft.selectedAreas.length === 0) return;
    setBuildError(null);
    setBuildStepIdx(0);
    setPhase('building');

    const normalizedProfile: UserLifeProfile = {
      ...draft,
      primaryAreas:
        draft.primaryAreas.length > 0
          ? draft.primaryAreas.filter((id) => draft.selectedAreas.includes(id)).slice(0, 2)
          : draft.selectedAreas.slice(0, 2),
      updatedAt: new Date().toISOString(),
    };

    const plan = deriveEnvironmentFromLifeProfile(normalizedProfile, {
      enabledCapabilities: config.enabledCapabilities,
      feedbackTone: tone,
    });
    const allCapIds = CAPABILITY_CATALOG.map((c) => c.id);
    const disableCapabilities = allCapIds.filter((id) => !plan.enabledCapabilities.includes(id));

    const clearTimers = () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
    clearTimers();

    timersRef.current = [
      window.setTimeout(() => mountedRef.current && setBuildStepIdx(1), 320),
      window.setTimeout(() => mountedRef.current && setBuildStepIdx(2), 680),
      window.setTimeout(() => mountedRef.current && setBuildStepIdx(3), 1040),
    ];

    try {
      const expectedSeeds = buildSeededTemplates(normalizedProfile).filter(
        (t) => !normalizedProfile.seededTemplates.includes(t.key)
      ).length;

      const ok = await onApplyEnvironment({
        enableCapabilities: plan.enabledCapabilities,
        disableCapabilities,
        overviewSections: plan.overviewSections,
        defaultDestination: plan.defaultDestination,
        pace: plan.pace,
        feedbackTone: tone,
        summary: plan.summary,
        understandingSummary: plan.understandingSummary,
        userLifeProfile: normalizedProfile,
        markArchitectCompleted: true,
        seedStarterItems: true,
      });

      clearTimers();
      if (!mountedRef.current) return;

      if (!ok) {
        setBuildError('Your personal setup could not be saved right now. Please try again.');
        return;
      }

      clearLandingSeed();
      setSeededCount(expectedSeeds);
      setBuildStepIdx(BUILD_STEPS.length);
      timersRef.current = [
        window.setTimeout(() => {
          if (mountedRef.current) setPhase('welcome');
        }, 380),
      ];
    } catch (err) {
      clearTimers();
      if (!mountedRef.current) return;
      setBuildError(err instanceof Error ? err.message : 'Unable to save your environment.');
    }
  };

  const handleSkip = () => {
    if (onSkip) onSkip();
    else onClose();
  };

  const displayStepIdx = Math.max(0, visibleSteps.indexOf(step)) + 1;
  const displayStepTotal = visibleSteps.length;
  const stepIndexLabel = `${String(displayStepIdx).padStart(2, '0')} / ${String(displayStepTotal).padStart(2, '0')}`;
  const stepSubtitle =
    phase === 'building'
      ? 'Building your environment'
      : phase === 'welcome'
      ? 'Ready to begin'
      : step === 3 && branchQuestions.length > 0
      ? `${stepIndexLabel} · ${activeBranch?.areaLabel || 'Details'} (${safeBranchIdx + 1}/${branchQuestions.length})`
      : `${stepIndexLabel} · ${STEP_LABELS[step]}`;

  const mobilePinnedCount =
    1 +
    (draft.primaryAreas.length > 0
      ? draft.primaryAreas.slice(0, 2).length
      : draft.selectedAreas.slice(0, 2).length);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Personalise my FORMA"
          initial={{ opacity: 0, scale: enteredFromPortal ? 0.96 : 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.24, ease: MOTION_EASE }}
          className="fixed inset-0 z-50 h-svh w-screen bg-canvas text-ink flex flex-col overflow-hidden"
        >
          {/* Ambient precision lines */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden opacity-40"
          >
            <div className="absolute -top-52 -right-52 w-[520px] h-[520px] rounded-full border border-rule" />
            <div className="absolute -bottom-56 -left-56 w-[460px] h-[460px] rounded-full border border-rule" />
          </div>

          {/* Header */}
          <header className="relative z-10 shrink-0 px-4 sm:px-8 h-16 border-b border-rule bg-canvas/96 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="h-8 w-8 rounded-full bg-accent text-accent-ink inline-flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold tracking-[-0.02em] truncate">
                  Personalise my FORMA
                </p>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted tabular-nums truncate">
                  {stepSubtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {canBuildNow && phase === 'interview' && step < 6 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleBuildNow()}
                  className="hidden sm:inline-flex rounded-full min-h-[38px] px-4 active:scale-[0.985]"
                >
                  Build my environment now
                </Button>
              )}
              {phase === 'interview' && step === 1 && !config.architectCompleted && (
                <button
                  type="button"
                  onClick={handleSkip}
                  className="min-h-[40px] px-3 rounded-full text-xs text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                >
                  Skip for now
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (next) playTactileClick();
                }}
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? 'Mute tactile clicks' : 'Enable tactile clicks'}
                className="h-11 w-11 rounded-full border border-rule bg-surface text-ink-secondary hover:text-ink hover:border-rule-strong inline-flex items-center justify-center transition-colors active:scale-[0.96] cursor-pointer"
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button
                type="button"
                disabled={phase === 'building'}
                onClick={onClose}
                aria-label="Close personal setup"
                className="h-11 w-11 rounded-full border border-rule bg-surface text-ink-secondary hover:text-ink hover:border-rule-strong inline-flex items-center justify-center transition-colors disabled:opacity-40 active:scale-[0.96] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Subtle continuous progress bar */}
          <div className="relative z-10 h-[2px] w-full bg-rule/60 shrink-0" aria-hidden="true">
            <motion.div
              className="h-full bg-accent origin-left"
              initial={false}
              animate={{ scaleX: Math.max(0.06, progressPercent / 100) }}
              transition={reducedMotion ? { duration: 0 } : { duration: 0.24, ease: MOTION_EASE }}
            />
          </div>

          {/* Two-pane architectural configurator (at most ONE scroll region) */}
          <div
            className={cn(
              'relative z-10 flex-1 min-h-0 overflow-hidden',
              phase === 'interview' && 'lg:grid lg:grid-cols-12'
            )}
          >
            {/* SOLE scrollable region: Question stage */}
            <main
              className={cn(
                'h-full overflow-y-auto overscroll-contain forma-scroll px-4 sm:px-8 py-6 sm:py-10 pb-[max(2.5rem,env(safe-area-inset-bottom))]',
                phase === 'interview' ? 'lg:col-span-7' : 'lg:col-span-12'
              )}
            >
              <div className={cn('mx-auto w-full', phase === 'interview' ? 'max-w-2xl' : 'max-w-3xl')}>
                {/* Compact mobile live blueprint strip */}
                {phase === 'interview' && (
                  <div className="lg:hidden mb-5 rounded-2xl border border-rule bg-surface/90 px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-ink shrink-0">
                        <span className="text-ink-muted mr-1">PIN</span>
                        {String(mobilePinnedCount).padStart(2, '0')}/03
                      </span>
                      <span className="h-3 w-px bg-rule shrink-0" aria-hidden="true" />
                      <span className="text-ink truncate">
                        {draft.rhythm.energyWindow
                          ? ENERGY_SHORT_LABEL[draft.rhythm.energyWindow]
                          : 'Flexible'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-ink">
                        <span className="text-ink-muted mr-1">CAP</span>
                        {derivedPlan.dailyItemCap}
                      </span>
                      <span className="h-3 w-px bg-rule" aria-hidden="true" />
                      <span className="text-ink-secondary">
                        +{newStarterCount}
                      </span>
                    </div>
                  </div>
                )}

                {phase === 'interview' && introActive && !overrideEditIntro && introSummaryParts.length > 0 && (
                  <div className="mb-6 flex items-center justify-between gap-3 rounded-full border border-rule bg-surface/90 pl-4 pr-2 py-1.5 text-xs text-ink-secondary">
                    <p className="min-w-0 truncate">
                      <span className="text-ink-muted">From your intro:</span>{' '}
                      <span className="font-medium text-ink">{introSummaryParts.join(' · ')}</span>
                    </p>
                    <button
                      type="button"
                      onClick={handleEditIntroAnswers}
                      className="min-h-[36px] px-3 rounded-full font-medium text-ink hover:bg-canvas transition-colors cursor-pointer shrink-0 active:scale-[0.97]"
                    >
                      Edit
                    </button>
                  </div>
                )}
              <AnimatePresence mode="wait">
                {/* STEP 1 — LIFE AREAS + FOCUS TAGS */}
                {phase === 'interview' && step === 1 && (
                  <motion.section
                    key="step-1"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.25, ease: MOTION_EASE }}
                    className="space-y-8"
                  >
                    <div className="space-y-2.5 text-center sm:text-left">
                      <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-ink-muted">
                        Step 1 · Build your operating stack
                      </p>
                      <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.06]">
                        What are you building &amp; disciplining right now?
                      </h1>
                      <p className="text-sm sm:text-base text-ink-secondary max-w-xl leading-relaxed">
                        Build your life. Don’t just manage it. Pick the core pillars you want front-and-center—everything else stays tucked cleanly in All Modules.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {LIFE_AREA_CATALOG.map((area) => {
                        const Icon = AREA_ICON[area.id];
                        const active = draft.selectedAreas.includes(area.id);
                        return (
                          <button
                            key={area.id}
                            type="button"
                            onClick={() => toggleArea(area.id)}
                            aria-pressed={active}
                            className={cn(
                              'min-h-[88px] rounded-[24px] border p-5 text-left transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.985] flex items-start gap-4 cursor-pointer',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-surface text-ink border-rule hover:border-rule-strong'
                            )}
                          >
                            <span
                              className={cn(
                                'h-10 w-10 rounded-2xl inline-flex items-center justify-center shrink-0 mt-0.5',
                                active
                                  ? 'bg-invert-chip text-accent-ink'
                                  : 'bg-canvas border border-rule text-ink'
                              )}
                            >
                              <Icon className="w-4 h-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-display text-base font-semibold tracking-[-0.02em]">
                                  {area.label}
                                </span>
                                {active && <Check className="w-4 h-4 shrink-0" />}
                              </div>
                              <p
                                className={cn(
                                  'text-xs mt-1 leading-relaxed',
                                  active ? 'opacity-85' : 'text-ink-secondary'
                                )}
                              >
                                {area.description}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Optional Focus Tags */}
                    <div className="space-y-3 pt-2">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                        Optional tracks (study &amp; runway)
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {PRIMARY_FOCUS_TAG_CATALOG.map((tag) => {
                          const active = draft.focusTags.includes(tag.id);
                          return (
                            <button
                              key={tag.id}
                              type="button"
                              onClick={() => toggleFocusTag(tag.id)}
                              aria-pressed={active}
                              className={cn(
                                'min-h-[44px] px-4 rounded-full border text-xs font-medium inline-flex items-center gap-2 transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.975] cursor-pointer',
                                active
                                  ? 'bg-accent text-accent-ink border-accent'
                                  : 'bg-surface text-ink-secondary border-rule hover:text-ink hover:border-rule-strong'
                              )}
                            >
                              {active && <Check className="w-3.5 h-3.5" />}
                              <span>{tag.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-rule flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs text-ink-muted">
                        {draft.selectedAreas.length === 0
                          ? 'Pick at least one area to continue.'
                          : `${draft.selectedAreas.length} area${draft.selectedAreas.length === 1 ? '' : 's'} selected${
                              draft.focusTags.length > 0 ? ` · ${draft.focusTags.length} tag${draft.focusTags.length === 1 ? '' : 's'}` : ''
                            }.`}
                      </p>
                      <Button
                        size="lg"
                        disabled={draft.selectedAreas.length === 0}
                        onClick={goNext}
                        className="rounded-full min-h-[46px] px-7"
                      >
                        Continue
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </motion.section>
                )}

                {/* STEP 2 — CURRENT SEASON PRIORITIES (TOP 1–2) */}
                {phase === 'interview' && step === 2 && (
                  <motion.section
                    key="step-2"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.25, ease: MOTION_EASE }}
                    className="space-y-8"
                  >
                    <div className="space-y-2.5">
                      <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-ink-muted">
                        Step 2 · Current season priorities
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.08]">
                        Which 1–2 areas matter most right now?
                      </h2>
                      <p className="text-sm text-ink-secondary max-w-xl leading-relaxed">
                        These will stay pinned right inside your main navigation. Everything else you
                        chose stays active and one click away in All Modules.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {draft.selectedAreas.map((areaId) => {
                        const meta = getAreaMeta(areaId);
                        const Icon = AREA_ICON[areaId];
                        const isPrimary = draft.primaryAreas.includes(areaId);
                        const pinIndex = draft.primaryAreas.indexOf(areaId);
                        return (
                          <button
                            key={areaId}
                            type="button"
                            onClick={() => togglePrimaryArea(areaId)}
                            aria-pressed={isPrimary}
                            className={cn(
                              'min-h-[76px] rounded-[24px] border p-5 text-left transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.985] flex items-center justify-between gap-3 cursor-pointer',
                              isPrimary
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-surface text-ink border-rule hover:border-rule-strong'
                            )}
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <Icon className="w-4 h-4 shrink-0" />
                              <span className="font-display text-base font-semibold truncate">
                                {meta.label}
                              </span>
                            </div>
                            <span
                              className={cn(
                                'font-mono text-[10px] uppercase tracking-[0.1em] px-2.5 py-1 rounded-full shrink-0',
                                isPrimary
                                  ? 'bg-invert-chip text-accent-ink'
                                  : 'bg-canvas text-ink-muted border border-rule'
                              )}
                            >
                              {isPrimary ? `Pinned #${pinIndex + 1}` : 'Pin'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="pt-4 border-t border-rule flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                      <Button variant="ghost" onClick={goBack} className="rounded-full min-h-[44px]">
                        <ArrowLeft className="w-4 h-4" />
                        Back
                      </Button>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <Button
                          variant="outline"
                          onClick={() => void handleBuildNow()}
                          className="rounded-full min-h-[46px] px-5"
                        >
                          Build my environment now
                        </Button>
                        <Button
                          size="lg"
                          onClick={goNext}
                          className="rounded-full min-h-[46px] px-7"
                        >
                          {branchQuestions.length > 0 ? 'Tailor these areas' : 'Continue'}
                          <ArrowRight className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </motion.section>
                )}

                {/* STEP 3 — DEEP BRANCHING PER CHOSEN AREA & TAG ONLY */}
                {phase === 'interview' && step === 3 && activeBranch && (
                  <motion.section
                    key={`step-3-${activeBranch.id}`}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.25, ease: MOTION_EASE }}
                    className="space-y-7"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-ink-muted">
                          {activeBranch.sourceType === 'tag' ? 'Focus tag' : 'Life area'} ·{' '}
                          {activeBranch.areaLabel}
                        </p>
                        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted tabular-nums">
                          {safeBranchIdx + 1} of {branchQuestions.length}
                        </span>
                      </div>
                      <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.08]">
                        {activeBranch.prompt}
                      </h2>
                      {activeBranch.helper && (
                        <p className="text-sm text-ink-secondary leading-relaxed max-w-xl">
                          {activeBranch.helper}
                        </p>
                      )}
                    </div>

                    {/* Large tappable chips */}
                    <div className="flex flex-wrap gap-2.5">
                      {activeBranch.options.map((opt) => {
                        const rawVal = draft.areaConfigs[activeBranch.field];
                        const active = Array.isArray(rawVal)
                          ? rawVal.includes(opt.value)
                          : rawVal === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setBranchValue(activeBranch.field, opt.value, activeBranch.kind)
                            }
                            aria-pressed={active}
                            className={cn(
                              'min-h-[52px] px-5 rounded-full border text-sm font-medium inline-flex items-center gap-2 transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.98] cursor-pointer',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-surface text-ink border-rule hover:border-rule-strong'
                            )}
                          >
                            {active && <Check className="w-4 h-4 shrink-0" />}
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Optional secondary sub-question (e.g., habit count, load, cadence) */}
                    {activeBranch.secondaryField && (
                      <div className="space-y-3 pt-4 border-t border-rule/70">
                        <p className="text-sm font-medium text-ink">
                          {activeBranch.secondaryField.prompt}
                        </p>
                        <div className="flex flex-wrap gap-2.5">
                          {activeBranch.secondaryField.options.map((opt) => {
                            const currVal = draft.areaConfigs[activeBranch.secondaryField!.field];
                            const active = currVal === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() =>
                                  setBranchValue(
                                    activeBranch.secondaryField!.field,
                                    opt.value,
                                    'single'
                                  )
                                }
                                aria-pressed={active}
                                className={cn(
                                  'min-h-[46px] px-4 rounded-full border text-xs font-medium inline-flex items-center gap-2 transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.98] cursor-pointer',
                                  active
                                    ? 'bg-accent text-accent-ink border-accent'
                                    : 'bg-surface text-ink-secondary border-rule hover:text-ink hover:border-rule-strong'
                                )}
                              >
                                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                                <span>{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Optional custom text */}
                    {activeBranch.customField && (
                      <div className="space-y-1.5 pt-1">
                        <label
                          htmlFor={`branch-custom-${activeBranch.id}`}
                          className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted block"
                        >
                          Optional custom note
                        </label>
                        <Input
                          id={`branch-custom-${activeBranch.id}`}
                          value={String(draft.areaConfigs[activeBranch.customField] || '')}
                          onChange={(e) =>
                            setBranchCustom(activeBranch.customField!, e.target.value)
                          }
                          placeholder={activeBranch.customPlaceholder || 'Add anything specific…'}
                          className="h-12 rounded-2xl text-sm bg-surface"
                        />
                      </div>
                    )}

                    <div className="pt-4 border-t border-rule flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                      <Button variant="ghost" onClick={goBack} className="rounded-full min-h-[44px]">
                        <ArrowLeft className="w-4 h-4" />
                        Back
                      </Button>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <Button
                          variant="outline"
                          onClick={() => void handleBuildNow()}
                          className="rounded-full min-h-[46px] px-5"
                        >
                          Build my environment now
                        </Button>
                        <Button
                          size="lg"
                          onClick={goNext}
                          className="rounded-full min-h-[46px] px-7"
                        >
                          {safeBranchIdx < branchQuestions.length - 1 ? 'Next area' : 'Continue'}
                          <ArrowRight className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </motion.section>
                )}

                {/* STEP 4 — REAL BOTTLENECK */}
                {phase === 'interview' && step === 4 && (
                  <motion.section
                    key="step-4"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.25, ease: MOTION_EASE }}
                    className="space-y-8"
                  >
                    <div className="space-y-2.5">
                      <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-ink-muted">
                        Step 4 · Real friction
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.08]">
                        What usually breaks consistency?
                      </h2>
                      <p className="text-sm text-ink-secondary max-w-xl leading-relaxed">
                        FORMA adapts your Overview around this — for example, capping visible daily
                        priorities to 3 when long lists feel overwhelming.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {BOTTLENECK_OPTIONS.map((opt) => {
                        const active = draft.bottleneck === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setBottleneck(opt.id)}
                            aria-pressed={active}
                            className={cn(
                              'min-h-[96px] rounded-[24px] border p-5 text-left transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.985] flex flex-col justify-between gap-2 cursor-pointer',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-surface text-ink border-rule hover:border-rule-strong'
                            )}
                          >
                            <div className="flex items-center justify-between gap-2 w-full">
                              <span className="font-display text-base font-semibold">
                                {opt.label}
                              </span>
                              {active && <Check className="w-4 h-4 shrink-0" />}
                            </div>
                            <p
                              className={cn(
                                'text-xs leading-relaxed',
                                active ? 'opacity-85' : 'text-ink-secondary'
                              )}
                            >
                              {opt.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <div className="pt-4 border-t border-rule flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                      <Button variant="ghost" onClick={goBack} className="rounded-full min-h-[44px]">
                        <ArrowLeft className="w-4 h-4" />
                        Back
                      </Button>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <Button
                          variant="outline"
                          onClick={() => void handleBuildNow()}
                          className="rounded-full min-h-[46px] px-5"
                        >
                          Build my environment now
                        </Button>
                        <Button
                          size="lg"
                          onClick={goNext}
                          className="rounded-full min-h-[46px] px-7"
                        >
                          Continue
                          <ArrowRight className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </motion.section>
                )}

                {/* STEP 5 — DAILY RHYTHM & ENERGY */}
                {phase === 'interview' && step === 5 && (
                  <motion.section
                    key="step-5"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.25, ease: MOTION_EASE }}
                    className="space-y-8"
                  >
                    <div className="space-y-2.5">
                      <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-ink-muted">
                        Step 5 · Daily rhythm &amp; energy
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.08]">
                        When should FORMA meet you each day?
                      </h2>
                      <p className="text-sm text-ink-secondary max-w-xl leading-relaxed">
                        Choose the check-in moments that fit your life and when your mind feels
                        clearest.
                      </p>
                    </div>

                    <div className="space-y-3">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                        Preferred check-in moments (pick any)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {CHECK_IN_OPTIONS.map((opt) => {
                          const active = draft.rhythm.checkInMoments.includes(opt.id);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => toggleCheckInMoment(opt.id)}
                              aria-pressed={active}
                              className={cn(
                                'min-h-[96px] rounded-[22px] border p-4 text-left transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.985] flex flex-col justify-between gap-2 cursor-pointer',
                                active
                                  ? 'bg-accent text-accent-ink border-accent'
                                  : 'bg-surface text-ink border-rule hover:border-rule-strong'
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-display text-sm font-semibold">
                                  {opt.label}
                                </span>
                                {active && <Check className="w-4 h-4 shrink-0" />}
                              </div>
                              <p
                                className={cn(
                                  'text-xs leading-snug',
                                  active ? 'opacity-85' : 'text-ink-secondary'
                                )}
                              >
                                {opt.description}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-3 pt-2">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                        Peak energy window
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {ENERGY_WINDOW_OPTIONS.map((opt) => {
                          const active = draft.rhythm.energyWindow === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setEnergyWindow(opt.id)}
                              aria-pressed={active}
                              className={cn(
                                'min-h-[76px] rounded-[22px] border p-4 text-left transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.985] flex flex-col justify-between gap-1.5 cursor-pointer',
                                active
                                  ? 'bg-accent text-accent-ink border-accent'
                                  : 'bg-surface text-ink border-rule hover:border-rule-strong'
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-display text-sm font-semibold flex items-center gap-1.5">
                                  <Clock className="w-3.5 h-3.5 shrink-0" />
                                  {opt.label}
                                </span>
                                {active && <Check className="w-4 h-4 shrink-0" />}
                              </div>
                              <p
                                className={cn(
                                  'text-xs leading-snug',
                                  active ? 'opacity-85' : 'text-ink-secondary'
                                )}
                              >
                                {opt.description}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-rule flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                      <Button variant="ghost" onClick={goBack} className="rounded-full min-h-[44px]">
                        <ArrowLeft className="w-4 h-4" />
                        Back
                      </Button>
                      <Button
                        size="lg"
                        onClick={goNext}
                        className="rounded-full min-h-[46px] px-7"
                      >
                        Preview my environment
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </motion.section>
                )}

                {/* STEP 6 — LIVE ENVIRONMENT PREVIEW & CONFIRMATION */}
                {phase === 'interview' && step === 6 && (
                  <motion.section
                    key="step-6"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.25, ease: MOTION_EASE }}
                    className="space-y-6"
                  >
                    <div className="space-y-2">
                      <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-ink-muted">
                        Step 6 · Live environment preview
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.08]">
                        Here is the FORMA about to be built.
                      </h2>
                      <p className="text-sm text-ink-secondary leading-relaxed">
                        Review everything below and click any Edit button to adjust before entering.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Pinned daily modules */}
                      <div className="rounded-[24px] bg-surface border border-rule p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                            Pinned daily modules
                          </p>
                          <button
                            type="button"
                            onClick={() => setStep(2)}
                            className="text-xs text-ink-secondary hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <span className="px-3 py-1.5 rounded-full bg-accent text-accent-ink text-xs font-medium">
                            Overview
                          </span>
                          {(draft.primaryAreas.length > 0
                            ? draft.primaryAreas
                            : draft.selectedAreas.slice(0, 2)
                          ).map((id) => (
                            <span
                              key={id}
                              className="px-3 py-1.5 rounded-full bg-accent text-accent-ink text-xs font-medium"
                            >
                              {getAreaMeta(id).label}
                            </span>
                          ))}
                        </div>
                        <p className="text-xs text-ink-muted leading-relaxed">
                          Always reachable in your primary bar. {secondaryModules.length} other
                          modules stay one click away under <strong className="text-ink">All Modules</strong>.
                        </p>
                      </div>

                      {/* Rhythm & daily cap */}
                      <div className="rounded-[24px] bg-surface border border-rule p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                            Rhythm &amp; daily cap
                          </p>
                          <button
                            type="button"
                            onClick={() => setStep(4)}
                            className="text-xs text-ink-secondary hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                        </div>
                        <div className="space-y-1.5 text-xs text-ink">
                          <p>
                            <span className="text-ink-muted">Visible daily priorities:</span>{' '}
                            <strong>Top {derivedPlan.dailyItemCap}</strong>
                            {draft.bottleneck === 'overwhelm' ? ' (calm anti-overwhelm cap)' : ''}
                          </p>
                          <p>
                            <span className="text-ink-muted">Check-in rhythm:</span>{' '}
                            <strong>
                              {draft.rhythm.checkInMoments.length > 0
                                ? draft.rhythm.checkInMoments
                                    .map((m) => CHECK_IN_OPTIONS.find((o) => o.id === m)?.label || m)
                                    .join(' · ')
                                : 'Flexible anytime'}
                            </strong>
                          </p>
                          <p>
                            <span className="text-ink-muted">Peak energy:</span>{' '}
                            <strong>
                              {ENERGY_WINDOW_OPTIONS.find((o) => o.id === draft.rhythm.energyWindow)
                                ?.label || 'Not specified'}
                            </strong>
                          </p>
                        </div>
                      </div>

                      {/* Starter items */}
                      <div className="rounded-[24px] bg-surface border border-rule p-5 space-y-3 md:col-span-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                            Starter items seeded from your answers ({newStarterCount} new)
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setBranchIdx(0);
                              setStep(branchQuestions.length > 0 ? 3 : 1);
                            }}
                            className="text-xs text-ink-secondary hover:text-ink inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" /> Edit details
                          </button>
                        </div>
                        {starterPreview.length === 0 ? (
                          <p className="text-xs text-ink-muted">
                            No starter items selected — your workspace will start clean.
                          </p>
                        ) : (
                          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {starterPreview.map((item) => {
                              const alreadySeeded = existingSeedSet.has(item.key);
                              return (
                                <li
                                  key={item.key}
                                  className="rounded-2xl bg-canvas border border-rule px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                                >
                                  <span className="truncate font-medium text-ink">{item.title}</span>
                                  <span className="font-mono text-[10px] uppercase text-ink-muted shrink-0">
                                    {alreadySeeded ? 'Already added' : item.kind}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>

                      {/* Accountability tone */}
                      <div className="rounded-[24px] bg-surface border border-rule p-5 space-y-3 md:col-span-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                            Feedback tone
                          </p>
                          <span className="text-[11px] text-ink-muted">
                            Overview sections:{' '}
                            {derivedPlan.overviewSections
                              .map((id) => OVERVIEW_SECTION_CATALOG.find((s) => s.id === id)?.label || id)
                              .join(', ')}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {FEEDBACK_TONE_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                tick();
                                setTone(opt.id);
                              }}
                              className={cn(
                                'min-h-[38px] px-4 rounded-full border text-xs font-medium transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.975] cursor-pointer',
                                tone === opt.id
                                  ? 'bg-accent text-accent-ink border-accent'
                                  : 'bg-canvas text-ink-secondary border-rule hover:text-ink'
                              )}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-rule flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Button variant="ghost" onClick={() => setStep(1)} className="rounded-full min-h-[44px]">
                          <Pencil className="w-3.5 h-3.5" />
                          Edit areas
                        </Button>
                        {onOpenAiRefine && (
                          <Button
                            variant="ghost"
                            onClick={() => {
                              onClose();
                              if (isAuthenticated && hasProAccess === false && onOpenBilling) {
                                onOpenBilling();
                              } else {
                                onOpenAiRefine();
                              }
                            }}
                            className="rounded-full min-h-[44px] text-ink-secondary"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            {isAuthenticated && hasProAccess === false
                              ? 'Refine with AI (Pro)'
                              : 'Refine with AI'}
                          </Button>
                        )}
                      </div>
                      <Button
                        size="lg"
                        onClick={() => void handleBuildNow()}
                        className="rounded-full min-h-[48px] px-8"
                      >
                        Build my FORMA
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </motion.section>
                )}

                {/* BUILDING */}
                {phase === 'building' && (
                  <motion.section
                    key="phase-building"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.25, ease: MOTION_EASE }}
                    className="max-w-lg mx-auto py-12 space-y-8 text-center"
                  >
                    <div className="mx-auto h-16 w-16 rounded-full bg-accent text-accent-ink flex items-center justify-center">
                      <Loader2 className={cn('w-6 h-6', !buildError && 'animate-spin')} />
                    </div>
                    <div className="space-y-2">
                      <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
                        {buildError ? 'Could not finish saving' : 'Shaping your environment…'}
                      </h2>
                      <p className="text-xs sm:text-sm text-ink-secondary">
                        {buildError || 'Just a moment while FORMA prepares your calm workspace.'}
                      </p>
                    </div>
                    <ul className="space-y-2.5 text-left rounded-[24px] bg-surface border border-rule p-5">
                      {BUILD_STEPS.map((label, idx) => {
                        const done = idx < buildStepIdx;
                        const active = idx === buildStepIdx && !buildError;
                        return (
                          <li key={label} className="flex items-center gap-3 text-xs">
                            <span
                              className={cn(
                                'h-5 w-5 rounded-full inline-flex items-center justify-center shrink-0 border',
                                done
                                  ? 'bg-accent text-accent-ink border-accent'
                                  : active
                                  ? 'border-ink text-ink'
                                  : 'border-rule text-ink-muted'
                              )}
                            >
                              {done ? <Check className="w-3 h-3" /> : idx + 1}
                            </span>
                            <span className={done || active ? 'text-ink font-medium' : 'text-ink-muted'}>
                              {label}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    {buildError && (
                      <div className="flex items-center justify-center gap-2">
                        <Button variant="outline" onClick={() => setPhase('interview')}>
                          Go back
                        </Button>
                        <Button onClick={() => void handleBuildNow()}>Try again</Button>
                      </div>
                    )}
                  </motion.section>
                )}

                {/* WELCOME */}
                {phase === 'welcome' && (
                  <motion.section
                    key="phase-welcome"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, ease: MOTION_EASE }}
                    className="max-w-xl mx-auto py-12 text-center space-y-7"
                  >
                    <div className="mx-auto h-14 w-14 rounded-full bg-accent text-accent-ink inline-flex items-center justify-center">
                      <Check className="w-6 h-6" />
                    </div>
                    <div className="space-y-3">
                      <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-ink-muted">
                        Environment ready
                      </p>
                      <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.06]">
                        Welcome to your FORMA.
                      </h2>
                      <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                        {derivedPlan.summary}
                        {seededCount > 0
                          ? ` Added ${seededCount} starter item${seededCount === 1 ? '' : 's'} tailored to your answers.`
                          : ''}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                      <Button
                        size="lg"
                        className="w-full sm:w-auto min-h-[48px] px-8 rounded-full"
                        onClick={() => {
                          onClose();
                          onEnterDestination?.('overview');
                        }}
                      >
                        Enter my workspace
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                      {onStartTour && (
                        <Button
                          variant="outline"
                          size="lg"
                          className="w-full sm:w-auto min-h-[48px] px-6 rounded-full"
                          onClick={() => {
                            onClose();
                            onStartTour();
                          }}
                        >
                          Take quick spotlight tour
                        </Button>
                      )}
                    </div>
                  </motion.section>
                )}
              </AnimatePresence>
              </div>
            </main>

            {/* Right pane: non-scrolling live assembling workspace blueprint (desktop) */}
            {phase === 'interview' && (
              <aside
                aria-label="Live workspace blueprint"
                className="hidden lg:flex lg:col-span-5 border-l border-rule bg-surface/35 overflow-hidden p-7 xl:p-9 items-center justify-center"
              >
                <WorkspaceBlueprintPanel
                  draft={draft}
                  dailyItemCap={derivedPlan.dailyItemCap}
                  secondaryModules={secondaryModules}
                  starterPreview={starterPreview}
                  newStarterCount={newStarterCount}
                  existingSeedSet={existingSeedSet}
                  reducedMotion={reducedMotion}
                />
              </aside>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
