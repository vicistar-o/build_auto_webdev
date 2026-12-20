import type { CommitmentStep, ProjectSessionDTO } from '../types';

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

export function getCommitmentStepRank(step?: string | null): number {
  if (!step) return 0;
  return STAGE4_STEP_DEPTH_MAP[step] ?? 0;
}

export function pickHighestCommitmentStep(
  ...steps: Array<string | null | undefined>
): CommitmentStep | null {
  let bestStep: CommitmentStep | null = null;
  let bestRank = 0;

  for (const rawStep of steps) {
    if (!rawStep) continue;
    const rank = getCommitmentStepRank(rawStep);
    if (rank <= 0) continue;
    const normalized: CommitmentStep =
      rawStep === 'workspace_verifying'
        ? 'workspace_confirm'
        : (rawStep as CommitmentStep);
    const effectiveRank = getCommitmentStepRank(normalized);
    if (effectiveRank >= bestRank) {
      bestRank = effectiveRank;
      bestStep = normalized;
    }
  }

  return bestStep;
}

export function resolvePeakCommitmentStep(
  session: Pick<
    ProjectSessionDTO,
    | 'funnelStep'
    | 'maxVisitedStep'
    | 'ownershipMode'
    | 'ownerName'
    | 'notifContact'
    | 'launchTimeline'
    | 'budgetRange'
  >,
  snapshotMaxStep?: string | null
): CommitmentStep | null {
  const hasOwner = Boolean(session.ownerName?.trim());
  const hasNotif = Boolean(session.notifContact?.trim());
  const hasTimeline = Boolean(session.launchTimeline?.trim());
  const hasBudget = Boolean(session.budgetRange?.trim());

  let inferredStep: CommitmentStep | null = null;
  if (hasOwner && hasNotif && hasTimeline && hasBudget) {
    inferredStep = 'final_commitment';
  } else if (hasOwner && hasNotif && hasTimeline) {
    inferredStep = 'budget_select';
  } else if (hasOwner && hasNotif) {
    inferredStep = 'launch_timeline';
  } else if (hasOwner) {
    inferredStep = 'notif_select';
  } else if (session.ownershipMode) {
    inferredStep = 'workspace_entry';
  }

  return pickHighestCommitmentStep(
    session.maxVisitedStep,
    session.funnelStep,
    snapshotMaxStep,
    inferredStep
  );
}

/**
 * Only auto-resume Stage 4 (ProjectCommitmentModal) if the user genuinely opened
 * Stage 4 or reached a real Stage-4 step — never from a default/stale snapshot
 * while still at Turn 0 scoping with the modal closed.
 */
export function shouldResumeCommitmentModal(
  session: Pick<
    ProjectSessionDTO,
    | 'funnelStep'
    | 'maxVisitedStep'
    | 'ownershipMode'
    | 'ownerName'
    | 'notifContact'
    | 'launchTimeline'
    | 'budgetRange'
  >,
  localModalOpen: boolean,
  snapshotMaxStep?: string | null
): CommitmentStep | null {
  const hasRealSessionStage4 =
    getCommitmentStepRank(session.maxVisitedStep) > 0 ||
    getCommitmentStepRank(session.funnelStep) > 0 ||
    Boolean(
      session.ownershipMode ||
        session.ownerName?.trim() ||
        session.notifContact?.trim() ||
        session.launchTimeline?.trim() ||
        session.budgetRange?.trim()
    );

  if (!localModalOpen && !hasRealSessionStage4) {
    return null;
  }

  return resolvePeakCommitmentStep(session, snapshotMaxStep);
}
