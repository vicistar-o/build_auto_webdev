export interface FlowLadderState {
  enterLineFlow: true;
  step: string;
  depth: number;
  exitPromptLock?: boolean;
  totalLadderDepth?: number;
}

export const STAGE4_STEP_DEPTH_MAP: Record<string, number> = {
  ownership_setup: 1,
  workspace_entry: 2,
  workspace_verifying: 2,
  workspace_confirm: 3,
  notif_select: 4,
  notif_input: 5,
  notif_confirm: 6,
  launch_timeline: 7,
  budget_select: 8,
  final_commitment: 9,
};

export const STAGE4_ORDERED_STEPS = [
  'ownership_setup',
  'workspace_entry',
  'workspace_confirm',
  'notif_select',
  'notif_input',
  'notif_confirm',
  'launch_timeline',
  'budget_select',
  'final_commitment',
] as const;

export interface FlowLadderEntry {
  state: FlowLadderState;
}

function getBasePathname(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname}${window.location.search}`;
}

export function seedFlowHistoryLadder(entries: FlowLadderEntry[]): void {
  if (typeof window === 'undefined' || !window.history || entries.length === 0) return;
  try {
    const baseUrl = getBasePathname();
    const total = entries.length;
    entries.forEach((entry, index) => {
      const stateWithMeta: FlowLadderState = {
        ...entry.state,
        totalLadderDepth: index + 1,
      };
      if (index === 0 && window.history.state?.enterLineFlow) {
        window.history.replaceState(stateWithMeta, '', baseUrl);
      } else {
        window.history.pushState(stateWithMeta, '', baseUrl);
      }
    });
    // Ensure top entry carries accurate totalLadderDepth
    const last = entries[entries.length - 1];
    window.history.replaceState(
      {
        ...last.state,
        totalLadderDepth: total,
      },
      '',
      baseUrl
    );
  } catch {
    // Ignore history API restrictions
  }
}

export function pushFlowHistoryStep(state: Omit<FlowLadderState, 'totalLadderDepth'>): void {
  if (typeof window === 'undefined' || !window.history) return;
  try {
    const prevDepth = Number(window.history.state?.totalLadderDepth) || 0;
    window.history.pushState(
      {
        ...state,
        totalLadderDepth: prevDepth + 1,
      },
      '',
      getBasePathname()
    );
  } catch {
    // Ignore
  }
}

export function popFlowHistorySilently(steps: number = 1): void {
  if (typeof window === 'undefined' || !window.history || steps <= 0) return;
  try {
    window.history.go(-steps);
  } catch {
    // Ignore
  }
}

export function ensureCushionAtBase(
  fallbackState: Omit<FlowLadderState, 'totalLadderDepth'>,
  _unused?: unknown,
  ladder?: FlowLadderEntry[]
): void {
  if (typeof window === 'undefined' || !window.history) return;
  try {
    if (!window.history.state?.enterLineFlow) {
      if (ladder && ladder.length > 0) {
        seedFlowHistoryLadder(ladder);
      } else {
        window.history.pushState(
          {
            ...fallbackState,
            totalLadderDepth: 1,
          },
          '',
          getBasePathname()
        );
      }
    }
  } catch {
    // Ignore
  }
}

export function unwindFlowHistoryToBase(): void {
  if (typeof window === 'undefined' || !window.history) return;
  try {
    const depth = Number(window.history.state?.totalLadderDepth) || 0;
    if (depth > 0) {
      window.history.go(-depth);
    }
  } catch {
    // Ignore
  }
}

export function unwindFlowHistoryToBaseAsync(): Promise<void> {
  if (typeof window === 'undefined' || !window.history) return Promise.resolve();
  try {
    const depth = Number(window.history.state?.totalLadderDepth) || 0;
    if (depth <= 0) return Promise.resolve();

    return new Promise((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const done = () => {
        if (settled) return;
        settled = true;
        window.removeEventListener('popstate', done);
        if (timer !== null) clearTimeout(timer);
        resolve();
      };
      timer = setTimeout(done, 120);
      window.addEventListener('popstate', done, { once: true });
      window.history.go(-depth);
    });
  } catch {
    return Promise.resolve();
  }
}
