import { describe, expect, it } from 'vitest';
import { shouldResumeCommitmentModal } from '../src/lib/flowHistoryLadder';

describe('Stage-4 commitment modal auto-resume guard (P0 regression)', () => {
  it('never auto-opens ownership_setup during Turn 0 scoping even if localStorage has stale maxVisitedStep', () => {
    const turnZeroSession = {
      funnelStep: 'scoping',
      maxVisitedStep: 'scoping',
      ownershipMode: null,
      ownerName: '',
      notifContact: '',
      launchTimeline: '',
      budgetRange: '',
    };

    expect(shouldResumeCommitmentModal(turnZeroSession, false, 'ownership_setup')).toBeNull();
    expect(shouldResumeCommitmentModal(turnZeroSession, false, null)).toBeNull();
    expect(shouldResumeCommitmentModal(turnZeroSession, false, undefined)).toBeNull();
  });

  it('resumes Stage 4 when the user actually opened the modal or reached a real Stage-4 step', () => {
    const turnZeroSession = {
      funnelStep: 'scoping',
      maxVisitedStep: 'scoping',
      ownershipMode: null,
      ownerName: '',
      notifContact: '',
      launchTimeline: '',
      budgetRange: '',
    };

    // Modal explicitly open in local snapshot
    expect(shouldResumeCommitmentModal(turnZeroSession, true, 'ownership_setup')).toBe(
      'ownership_setup'
    );

    // Real Stage-4 progress saved on the server session
    const stage4Session = {
      ...turnZeroSession,
      funnelStep: 'workspace_entry',
      maxVisitedStep: 'workspace_entry',
      ownershipMode: 'managed_business_ownership' as const,
    };
    expect(shouldResumeCommitmentModal(stage4Session, false, null)).toBe('workspace_entry');
  });

  it('never auto-opens Stage 4 when WhatsApp contact was captured early at preview_ready unlock', () => {
    const previewUnlockedSession = {
      funnelStep: 'preview_ready',
      maxVisitedStep: 'preview_ready',
      ownershipMode: null,
      ownerName: '',
      notifContact: '+2348031234567',
      launchTimeline: '',
      budgetRange: '',
    };
    expect(shouldResumeCommitmentModal(previewUnlockedSession, false, null)).toBeNull();
  });
});
