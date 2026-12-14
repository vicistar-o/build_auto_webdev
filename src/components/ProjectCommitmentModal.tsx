import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  HelpCircle,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  CommitmentStep,
  ExitView,
  NotifMethod,
  OwnershipMode,
  ProjectSessionDTO,
  PublicPlatformConfig,
} from '../types';
import {
  clearStep4Progress,
  flushTelemetry,
  initPaymentTransaction,
  logFunnelTelemetry,
  patchFunnelState,
  saveStep4Progress,
  submitExitInquiry,
  uploadPaymentProofFile,
  verifyPaymentTransaction,
  writeActiveModalSnapshot,
} from '../lib/api';
import {
  ensureCushionAtBase,
  popFlowHistorySilently,
  pushFlowHistoryStep,
  seedFlowHistoryLadder,
  unwindFlowHistoryToBase,
  unwindFlowHistoryToBaseAsync,
  type FlowLadderEntry,
} from '../lib/flowHistoryLadder';
import { triggerHaptic } from '../lib/haptics';
import { closeKorapayModal, openKorapayModal } from '../lib/korapayCheckout';
import {
  formatNigerianPhoneDisplay,
  isNigerianPhoneComplete,
  maskNigerianPhone,
  sanitizeNigerianPhoneInput,
} from '../lib/phoneUtils';

const STEP_DEPTH_MAP: Record<CommitmentStep, number> = {
  ownership_setup: 1,
  workspace_entry: 2,
  workspace_verifying: 2,
  workspace_confirm: 3,
  notif_select: 4,
  notif_input: 5,
  notif_confirm: 6,
  final_commitment: 7,
};

interface ProjectCommitmentModalProps {
  open: boolean;
  session: ProjectSessionDTO;
  config: PublicPlatformConfig;
  initialStep?: CommitmentStep;
  initialExitView?: ExitView;
  triggeredFeature: string;
  onClose: () => void;
  onSessionUpdated: (updated: ProjectSessionDTO) => void;
}

export function ProjectCommitmentModal(props: ProjectCommitmentModalProps) {
  if (!props.open) return null;
  return (
    <ProjectCommitmentModalInner
      key={`${props.session.id}-${props.initialStep ?? 'ownership_setup'}-${props.initialExitView ?? 'none'}-${props.triggeredFeature}`}
      {...props}
    />
  );
}

function ProjectCommitmentModalInner({
  open,
  session,
  config,
  initialStep = 'ownership_setup',
  initialExitView = 'none',
  triggeredFeature,
  onClose,
  onSessionUpdated,
}: ProjectCommitmentModalProps) {
  const navigate = useNavigate();

  const [currentStep, setCurrentStep] = useState<CommitmentStep>(initialStep);
  const currentStepRef = useRef<CommitmentStep>(initialStep);

  const [exitView, setExitView] = useState<ExitView>(initialExitView);
  const exitViewRef = useRef<ExitView>(initialExitView);

  const [navDirection, setNavDirection] = useState<'forward' | 'back'>('forward');
  const isForward = navDirection === 'forward';
  const stepDepthRef = useRef<number>(STEP_DEPTH_MAP[initialStep] || 1);
  const maxVisitedStepRef = useRef<CommitmentStep>(
    (session.maxVisitedStep as CommitmentStep) || initialStep
  );
  const isForceClosingRef = useRef(false);
  const modalOpenRef = useRef(open);

  // Step 1-3 User Inputs
  const [ownershipMode, setOwnershipMode] = useState<OwnershipMode | null>(
    session.ownershipMode || null
  );
  const [projectTitle, setProjectTitle] = useState(
    session.projectTitle || session.extractedSpec.businessName || session.extractedSpec.projectTitle || ''
  );
  const [ownerName, setOwnerName] = useState(session.ownerName || '');
  const [verificationStage, setVerificationStage] = useState(1);

  const [notifMethod, setNotifMethod] = useState<NotifMethod>(session.notifMethod || 'whatsapp');
  const [notifContact, setNotifContact] = useState(session.notifContact || '');

  // Step 4B Audio Gate
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playPromiseRef = useRef<Promise<void> | null>(null);
  const isPlayPromisePendingRef = useRef(false);
  const shouldBePlayingRef = useRef(false);
  const pendingSeekTimeRef = useRef<number | null>(null);
  const scrubTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(28);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [audioQualified, setAudioQualified] = useState(Boolean(session.audioQualified));
  const [audioHighlight, setAudioHighlight] = useState(false);

  // Payment & Proof Fallback States
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentStatusNote, setPaymentStatusNote] = useState('');
  const [showTransferSheet, setShowTransferSheet] = useState(false);
  const [activePayReference, setActivePayReference] = useState(session.korapayReference || '');
  const [hasLiveKorapayKey, setHasLiveKorapayKey] = useState(config.hasLiveKorapayKey);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);

  // Exit-Intent Inquiry ("Having issues?")
  const [inquiryWhatsapp, setInquiryWhatsapp] = useState(session.notifContact || '');
  const [inquiryQuestion, setInquiryQuestion] = useState('');
  const [submittingInquiry, setSubmittingInquiry] = useState(false);
  const [inquiryId, setInquiryId] = useState<string | null>(null);
  const [inquiryError, setInquiryError] = useState('');

  const fee = config.commitmentFee || 5000;
  const anchorFee = config.standardAnchorFee || 25000;
  const hasAnchorDiscount = anchorFee > fee;
  const audioUrl = config.audioUrl || '/audio/final-cta.mp3';

  const ladderSnapRef = useRef({ ownerName, notifContact });

  // Keep refs synchronized outside render for popstate & ladder helpers
  useEffect(() => {
    currentStepRef.current = currentStep;
    exitViewRef.current = exitView;
    modalOpenRef.current = open;
    ladderSnapRef.current = { ownerName, notifContact };
  }, [currentStep, exitView, open, ownerName, notifContact]);

  // Log opening telemetry once per mount
  useEffect(() => {
    logFunnelTelemetry(session.id, 'opened_commitment_modal', 'engagement', initialStep, {
      triggeredFeature,
    });
  }, [session.id, initialStep, triggeredFeature]);

  // Preload audio as soon as modal opens so MTN/Airtel mobile browsers don't buffer on Step 4B
  useEffect(() => {
    if (open && audioRef.current && audioRef.current.readyState === 0) {
      try {
        audioRef.current.load();
      } catch {
        // Ignore WebView preload blocks
      }
    }
  }, [open, audioUrl]);

  // Body scroll lock
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Persist sessionStorage active snapshot for WebView tab reloads
  useEffect(() => {
    if (!open) {
      writeActiveModalSnapshot(null);
      return;
    }
    writeActiveModalSnapshot({
      sessionId: session.id,
      modalOpen: true,
      currentStep:
        currentStep === 'workspace_verifying'
          ? ownerName
            ? 'workspace_confirm'
            : 'workspace_entry'
          : currentStep,
      exitView,
      triggeredFeature,
      ownershipMode,
      projectTitle,
      ownerName,
      notifMethod,
      notifContact,
      maxVisitedStep: maxVisitedStepRef.current,
    });
  }, [
    open,
    session.id,
    currentStep,
    exitView,
    triggeredFeature,
    ownershipMode,
    projectTitle,
    ownerName,
    notifMethod,
    notifContact,
  ]);

  // Save Step 4 progress to localStorage
  useEffect(() => {
    if (open && currentStep === 'final_commitment' && ownerName && notifContact) {
      saveStep4Progress({
        sessionId: session.id,
        slug: session.slug,
        projectTitle: projectTitle || session.projectTitle,
        ownerName,
        notifMethod,
        notifContact,
        notifDisplay:
          notifMethod === 'email' ? notifContact : formatNigerianPhoneDisplay(notifContact),
        step: 'final_commitment',
        timestamp: Date.now(),
      });
    }
  }, [open, currentStep, session.id, session.slug, session.projectTitle, projectTitle, ownerName, notifMethod, notifContact]);

  // Rhythmic vibration choreography matching EnterLineCTA
  useEffect(() => {
    if (!open || !isForward || exitView !== 'none') return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (currentStep === 'ownership_setup') {
      timers.push(setTimeout(() => triggerHaptic('tick'), 1500));
      timers.push(setTimeout(() => triggerHaptic('cardReveal'), 3200));
      timers.push(setTimeout(() => triggerHaptic('cardReveal'), 3600));
    } else if (currentStep === 'workspace_entry') {
      timers.push(setTimeout(() => triggerHaptic('tick'), 1500));
      timers.push(setTimeout(() => triggerHaptic('tick'), 3200));
    } else if (currentStep === 'notif_select') {
      timers.push(setTimeout(() => triggerHaptic('tick'), 1500));
      timers.push(setTimeout(() => triggerHaptic('cardReveal'), 3200));
      timers.push(setTimeout(() => triggerHaptic('cardReveal'), 3600));
      timers.push(setTimeout(() => triggerHaptic('cardReveal'), 3900));
    } else if (currentStep === 'notif_confirm') {
      timers.push(setTimeout(() => triggerHaptic('cardReveal'), 3000));
    }
    return () => timers.forEach(clearTimeout);
  }, [open, currentStep, isForward, exitView]);

  const safePauseAudio = useCallback(() => {
    shouldBePlayingRef.current = false;
    if (scrubTimerRef.current) {
      clearTimeout(scrubTimerRef.current);
      scrubTimerRef.current = null;
    }
    if (!audioRef.current) return;
    const pending = playPromiseRef.current;
    if (pending) {
      pending
        .then(() => {
          if (!shouldBePlayingRef.current && audioRef.current) {
            audioRef.current.pause();
            setIsPlayingAudio(false);
          }
        })
        .catch(() => {});
    } else {
      try {
        audioRef.current.pause();
        setIsPlayingAudio(false);
      } catch {
        // Ignore
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      safePauseAudio();
    };
  }, [safePauseAudio]);

  const buildLadderEntries = useCallback((targetStep: CommitmentStep): FlowLadderEntry[] => {
    const snap = ladderSnapRef.current;
    const hasWorkspace = Boolean(snap.ownerName.trim());
    const hasContact = Boolean(snap.notifContact.trim().length >= 5);

    const ordered: CommitmentStep[] = [
      'ownership_setup',
      'workspace_entry',
      ...(hasWorkspace || targetStep === 'workspace_confirm' ? (['workspace_confirm'] as CommitmentStep[]) : []),
      'notif_select',
      'notif_input',
      ...(hasContact || targetStep === 'notif_confirm' ? (['notif_confirm'] as CommitmentStep[]) : []),
      'final_commitment',
    ];

    const effective =
      targetStep === 'workspace_verifying'
        ? hasWorkspace
          ? 'workspace_confirm'
          : 'workspace_entry'
        : targetStep;

    const idx = ordered.indexOf(effective);
    const slice = idx >= 0 ? ordered.slice(0, idx + 1) : ordered;

    return [
      {
        state: {
          enterLineFlow: true,
          exitPromptLock: true,
          step: 'exit_prompt',
          depth: 0,
        },
      },
      ...slice.map((s) => ({
        state: {
          enterLineFlow: true as const,
          step: s,
          depth: STEP_DEPTH_MAP[s] || 1,
        },
      })),
    ];
  }, []);

  useEffect(() => {
    if (!open) return;
    seedFlowHistoryLadder(buildLadderEntries(initialStep));
  }, [open, initialStep, buildLadderEntries]);

  const advanceToStep = useCallback(
    (nextStep: CommitmentStep) => {
      const nextDepth = STEP_DEPTH_MAP[nextStep] || stepDepthRef.current + 1;
      stepDepthRef.current = nextDepth;
      if ((STEP_DEPTH_MAP[nextStep] || 0) > (STEP_DEPTH_MAP[maxVisitedStepRef.current] || 0)) {
        maxVisitedStepRef.current = nextStep;
      }
      setNavDirection('forward');
      pushFlowHistoryStep({ enterLineFlow: true, step: nextStep, depth: nextDepth });
      currentStepRef.current = nextStep;
      setCurrentStep(nextStep);
      logFunnelTelemetry(session.id, `viewed_step_${nextStep}`, 'funnel_step', nextStep);
    },
    [session.id]
  );

  const getPreviousStep = useCallback(
    (step: CommitmentStep): CommitmentStep | 'exit' => {
      const hasWorkspace = Boolean(ownerName.trim());
      const hasContact = Boolean(notifContact.trim().length >= 5);
      switch (step) {
        case 'final_commitment':
          return hasContact ? 'notif_confirm' : 'notif_input';
        case 'notif_confirm':
          return 'notif_input';
        case 'notif_input':
          return 'notif_select';
        case 'notif_select':
          return hasWorkspace ? 'workspace_confirm' : 'workspace_entry';
        case 'workspace_confirm':
        case 'workspace_verifying':
          return 'workspace_entry';
        case 'workspace_entry':
          return 'ownership_setup';
        case 'ownership_setup':
        default:
          return 'exit';
      }
    },
    [ownerName, notifContact]
  );

  const handleForceClose = useCallback(() => {
    triggerHaptic('light');
    writeActiveModalSnapshot(null);
    safePauseAudio();
    isForceClosingRef.current = true;
    modalOpenRef.current = false;
    unwindFlowHistoryToBase();
    onClose();
    setTimeout(() => {
      isForceClosingRef.current = false;
    }, 500);
  }, [onClose, safePauseAudio]);

  const handleResumeToFurthestStep = useCallback(() => {
    triggerHaptic('medium');
    safePauseAudio();
    let target: CommitmentStep = maxVisitedStepRef.current || 'ownership_setup';
    if (target === 'final_commitment' && !notifContact.trim()) {
      target = 'notif_input';
    }
    if ((target === 'notif_select' || target === 'notif_input' || target === 'notif_confirm' || target === 'final_commitment') && !ownerName.trim()) {
      target = ownershipMode ? 'workspace_entry' : 'ownership_setup';
    }
    if (target === 'workspace_verifying') {
      target = ownerName.trim() ? 'workspace_confirm' : 'workspace_entry';
    }
    stepDepthRef.current = STEP_DEPTH_MAP[target] || 1;
    setNavDirection('forward');
    seedFlowHistoryLadder(buildLadderEntries(target));
    currentStepRef.current = target;
    setCurrentStep(target);
    exitViewRef.current = 'none';
    setExitView('none');
  }, [buildLadderEntries, notifContact, ownerName, ownershipMode, safePauseAudio]);

  // Native hardware back / popstate listener
  useEffect(() => {
    if (!open) return;
    const onPopState = () => {
      safePauseAudio();
      if (isForceClosingRef.current || !modalOpenRef.current) return;

      if (exitViewRef.current === 'exit_prompt') {
        handleForceClose();
        return;
      }
      if (exitViewRef.current === 'need_help' || exitViewRef.current === 'inquiry_sent') {
        handleResumeToFurthestStep();
        return;
      }

      const prevStep = getPreviousStep(currentStepRef.current);
      if (prevStep === 'exit') {
        ensureCushionAtBase(
          { enterLineFlow: true, exitPromptLock: true, step: 'exit_prompt', depth: 0 },
          undefined,
          [{ state: { enterLineFlow: true, exitPromptLock: true, step: 'exit_prompt', depth: 0 } }]
        );
        triggerHaptic('light');
        exitViewRef.current = 'exit_prompt';
        setExitView('exit_prompt');
      } else {
        setNavDirection('back');
        stepDepthRef.current = STEP_DEPTH_MAP[prevStep] || 1;
        currentStepRef.current = prevStep;
        setCurrentStep(prevStep);
        ensureCushionAtBase(
          { enterLineFlow: true, step: prevStep, depth: stepDepthRef.current },
          undefined,
          buildLadderEntries(prevStep)
        );
        triggerHaptic('light');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [open, buildLadderEntries, getPreviousStep, handleForceClose, handleResumeToFurthestStep, safePauseAudio]);

  // UI Back button
  const handleGoBack = () => {
    triggerHaptic('light');
    safePauseAudio();
    if (exitView === 'need_help' || exitView === 'inquiry_sent') {
      handleResumeToFurthestStep();
      return;
    }
    const prevStep = getPreviousStep(currentStep);
    if (prevStep === 'exit') {
      if (Number(window.history.state?.totalLadderDepth) > 1) {
        popFlowHistorySilently(1);
      }
      exitViewRef.current = 'exit_prompt';
      setExitView('exit_prompt');
      logFunnelTelemetry(session.id, 'viewed_exit_prompt', 'engagement', currentStep);
      return;
    }
    setNavDirection('back');
    stepDepthRef.current = STEP_DEPTH_MAP[prevStep] || 1;
    currentStepRef.current = prevStep;
    setCurrentStep(prevStep);
    if (Number(window.history.state?.totalLadderDepth) > 1) {
      popFlowHistorySilently(1);
    } else {
      ensureCushionAtBase(
        { enterLineFlow: true, step: prevStep, depth: stepDepthRef.current },
        undefined,
        buildLadderEntries(prevStep)
      );
    }
  };

  // Step 1 Selection
  const handleSelectOwnership = (mode: OwnershipMode) => {
    triggerHaptic('rhythmTap');
    setOwnershipMode(mode);
    void patchFunnelState(session.id, {
      ownershipMode: mode,
      triggeredFeature,
      funnelStep: 'workspace_entry',
      maxVisitedStep: 'workspace_entry',
    }).then((r) => r.session && onSessionUpdated(r.session));
    advanceToStep('workspace_entry');
  };

  // Step 2A -> 2B (5s) -> 2C Trophy Card
  const handleStartWorkspaceScan = async () => {
    const cleanTitle = projectTitle.trim() || session.projectTitle;
    const cleanOwner = ownerName.trim();
    if (!cleanTitle || cleanOwner.length < 2) return;

    triggerHaptic('medium');
    setProjectTitle(cleanTitle);
    setOwnerName(cleanOwner);
    setVerificationStage(1);
    currentStepRef.current = 'workspace_verifying';
    setCurrentStep('workspace_verifying');

    setTimeout(() => {
      setVerificationStage(2);
      triggerHaptic('stagePulse');
    }, 1700);
    setTimeout(() => {
      setVerificationStage(3);
      triggerHaptic('stagePulse');
    }, 3400);

    const syncPromise = patchFunnelState(session.id, {
      projectTitle: cleanTitle,
      ownerName: cleanOwner,
      funnelStep: 'workspace_confirm',
      maxVisitedStep: 'workspace_confirm',
    }).catch(() => null);

    const [res] = await Promise.all([
      syncPromise,
      new Promise<void>((resolve) => setTimeout(resolve, 5000)),
    ]);

    if (res?.session) onSessionUpdated(res.session);
    advanceToStep('workspace_confirm');
    triggerHaptic('celebration');
  };

  // Step 3A Selection
  const handleSelectNotifMethod = (method: NotifMethod) => {
    triggerHaptic('rhythmTap');
    setNotifMethod(method);
    setNotifContact('');
    advanceToStep('notif_input');
  };

  // Step 3B Contact Input -> Instant Database Lead Save
  const handleSubmitNotifContact = async () => {
    const valid =
      notifMethod === 'email'
        ? notifContact.includes('@') && notifContact.trim().length >= 5
        : isNigerianPhoneComplete(notifContact);
    if (!valid) return;

    triggerHaptic('medium');
    const display =
      notifMethod === 'email' ? notifContact.trim() : formatNigerianPhoneDisplay(notifContact);
    setInquiryWhatsapp(notifMethod === 'email' ? inquiryWhatsapp : notifContact);

    const res = await patchFunnelState(session.id, {
      notifMethod,
      notifContact: notifContact.trim(),
      notifDisplay: display,
      contactCaptured: true,
      funnelStep: 'notif_confirm',
      maxVisitedStep: 'notif_confirm',
    }).catch(() => null);
    if (res?.session) onSessionUpdated(res.session);
    logFunnelTelemetry(session.id, 'captured_step3_contact_lead', 'conversion', 'notif_input', {
      channel: notifMethod,
    });
    advanceToStep('notif_confirm');
  };

  // Step 3C Confirm -> Straight to Step 4B (skip Step 4A text gate)
  const handleConfirmNotifContact = () => {
    triggerHaptic('medium');
    void patchFunnelState(session.id, {
      funnelStep: 'final_commitment',
      maxVisitedStep: 'final_commitment',
    }).then((r) => r.session && onSessionUpdated(r.session));
    advanceToStep('final_commitment');
  };

  // Audio Controls
  const safelyApplyTime = useCallback(
    (targetTime: number) => {
      if (!audioRef.current) return;
      try {
        const dur =
          Number.isFinite(audioRef.current.duration) && audioRef.current.duration > 0
            ? audioRef.current.duration
            : audioDuration || 28;
        const clamped = Math.max(0, Math.min(targetTime, Math.max(0, dur - 0.15)));
        if (audioRef.current.readyState >= 1) {
          audioRef.current.currentTime = clamped;
          pendingSeekTimeRef.current = null;
        } else {
          pendingSeekTimeRef.current = clamped;
        }
      } catch {
        pendingSeekTimeRef.current = targetTime;
      }
    },
    [audioDuration]
  );

  const handleToggleAudio = async () => {
    if (!audioRef.current) return;
    triggerHaptic('light');
    setIsScrubbing(false);
    if (scrubTimerRef.current) clearTimeout(scrubTimerRef.current);

    if (isPlayingAudio) {
      shouldBePlayingRef.current = false;
      safePauseAudio();
      return;
    }

    shouldBePlayingRef.current = true;
    if (audioRef.current.error || !audioRef.current.src) {
      try {
        audioRef.current.src = audioUrl;
        audioRef.current.load();
      } catch {
        // Ignore
      }
    }

    const dur =
      Number.isFinite(audioRef.current.duration) && audioRef.current.duration > 0
        ? audioRef.current.duration
        : audioDuration || 28;
    if (audioRef.current.ended || audioRef.current.currentTime >= dur - 0.2) {
      try {
        audioRef.current.currentTime = 0;
      } catch {
        // Ignore
      }
      setAudioCurrentTime(0);
    }

    if (isPlayPromisePendingRef.current && playPromiseRef.current) {
      await Promise.race([playPromiseRef.current, new Promise((r) => setTimeout(r, 250))]).catch(
        () => {}
      );
    }

    try {
      isPlayPromisePendingRef.current = true;
      const promise = audioRef.current.play();
      if (promise !== undefined) {
        playPromiseRef.current = promise;
        await promise;
      }
      if (!shouldBePlayingRef.current) {
        audioRef.current.pause();
        setIsPlayingAudio(false);
        return;
      }
      setIsPlayingAudio(true);
      logFunnelTelemetry(session.id, 'played_woman_voice_audio', 'engagement', 'final_commitment');
    } catch {
      setIsPlayingAudio(false);
    } finally {
      isPlayPromisePendingRef.current = false;
      playPromiseRef.current = null;
    }
  };

  // Fix Trap 5: Tapping the locked bottom CTA auto-starts audio & highlights the player!
  const handleLockedBottomTap = () => {
    setAudioHighlight(true);
    setTimeout(() => setAudioHighlight(false), 1200);
    if (!isPlayingAudio) {
      void handleToggleAudio();
    } else {
      triggerHaptic('tick');
    }
  };

  const formatTime = (sec: number) => {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Complete Payment -> Navigate to Kickoff Room
  const finalizeToKickoffRoom = useCallback(
    async (updated: ProjectSessionDTO) => {
      onSessionUpdated(updated);
      clearStep4Progress();
      writeActiveModalSnapshot(null);
      isForceClosingRef.current = true;
      modalOpenRef.current = false;
      await unwindFlowHistoryToBaseAsync();
      onClose();
      navigate(`/project/${updated.slug}`, { replace: true });
    },
    [navigate, onClose, onSessionUpdated]
  );

  // Launch Korapay Checkout OR Transfer Sheet
  const handleStartPayment = async () => {
    safePauseAudio();
    triggerHaptic('heavy');
    setPaymentBusy(true);
    setPaymentStatusNote('');
    logFunnelTelemetry(session.id, 'clicked_final_pay_cta', 'conversion', 'final_commitment', {
      fee,
    });
    await flushTelemetry(session.id);

    try {
      const init = await initPaymentTransaction(session.id, 'bank_transfer');
      setActivePayReference(init.reference);
      setHasLiveKorapayKey(init.hasLiveKorapayKey);

      if (init.korapayPublicKey) {
        await openKorapayModal({
          publicKey: init.korapayPublicKey,
          reference: init.reference,
          amountNgn: init.amountNgn,
          customerName: init.customerName,
          customerEmail: init.customerEmail,
          narration: init.narration,
          notificationUrl: init.notificationUrl,
          metadata: init.metadata,
          onSuccess: async (data) => {
            closeKorapayModal();
            setPaymentBusy(true);
            setPaymentStatusNote('Verifying your ₦' + init.amountNgn.toLocaleString() + ' payment…');
            try {
              const verified = await verifyPaymentTransaction({
                sessionId: session.id,
                reference: data.reference || init.reference,
              });
              if (verified.verified && verified.session) {
                triggerHaptic('celebration');
                void finalizeToKickoffRoom(verified.session);
              } else {
                setShowTransferSheet(true);
                setPaymentStatusNote(
                  verified.message ||
                    'Transfer is still settling on the banking switch. Click Re-Verify below or upload your receipt.'
                );
              }
            } catch (err) {
              setShowTransferSheet(true);
              setPaymentStatusNote(err instanceof Error ? err.message : 'Verification pending');
            } finally {
              setPaymentBusy(false);
            }
          },
          onPending: () => {
            setShowTransferSheet(true);
            setPaymentStatusNote(
              'Bank transfer is taking longer than 20 seconds to confirm. You can keep waiting, click Re-Verify below, or upload your transfer receipt.'
            );
          },
          onFailed: () => {
            setPaymentBusy(false);
            setShowTransferSheet(true);
            setPaymentStatusNote('Payment did not complete. Try again or use direct bank transfer.');
          },
          onError: () => {
            setPaymentBusy(false);
            setShowTransferSheet(true);
            setPaymentStatusNote('Checkout window encountered an issue. You can retry or complete via direct transfer below.');
          },
          onClose: () => {
            setPaymentBusy(false);
          },
        });
      } else {
        setShowTransferSheet(true);
      }
    } catch (err) {
      setShowTransferSheet(true);
      setPaymentStatusNote(err instanceof Error ? err.message : 'Could not open payment window');
    } finally {
      setPaymentBusy(false);
    }
  };

  const handleUploadProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofFile || uploadingProof) return;
    triggerHaptic('medium');
    setUploadingProof(true);
    setPaymentStatusNote('');
    try {
      const res = await uploadPaymentProofFile(session.id, proofFile);
      if (res.uploaded && res.session) {
        triggerHaptic('celebration');
        void finalizeToKickoffRoom(res.session);
      }
    } catch (err) {
      setPaymentStatusNote(err instanceof Error ? err.message : 'Receipt upload failed');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleReverifyKorapayPayment = async () => {
    if (!activePayReference) return;
    triggerHaptic('medium');
    setPaymentBusy(true);
    setPaymentStatusNote('Checking latest Korapay transfer settlement status…');
    try {
      const verified = await verifyPaymentTransaction({
        sessionId: session.id,
        reference: activePayReference,
      });
      if (verified.verified && verified.session) {
        closeKorapayModal();
        triggerHaptic('celebration');
        void finalizeToKickoffRoom(verified.session);
      } else {
        setPaymentStatusNote(
          verified.message || 'Transfer is still pending settlement. Wait 10 seconds or upload your receipt below.'
        );
      }
    } catch (err) {
      setPaymentStatusNote(err instanceof Error ? err.message : 'Could not re-verify payment yet');
    } finally {
      setPaymentBusy(false);
    }
  };

  const handleSandboxDevConfirm = async () => {
    setPaymentBusy(true);
    try {
      const ref = activePayReference || (await initPaymentTransaction(session.id, 'sandbox_demo')).reference;
      const verified = await verifyPaymentTransaction({
        sessionId: session.id,
        reference: ref,
        sandboxDemo: true,
      });
      if (verified.verified && verified.session) {
        triggerHaptic('celebration');
        void finalizeToKickoffRoom(verified.session);
      }
    } catch (err) {
      setPaymentStatusNote(err instanceof Error ? err.message : 'Test confirmation failed');
    } finally {
      setPaymentBusy(false);
    }
  };

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setInquiryError('');
    if (!inquiryQuestion.trim()) {
      setInquiryError('Please type your question first.');
      return;
    }
    if (inquiryWhatsapp.replace(/\D/g, '').length < 10) {
      setInquiryError('Please enter a valid WhatsApp number so our team can reach you.');
      return;
    }
    setSubmittingInquiry(true);
    try {
      const res = await submitExitInquiry({
        sessionId: session.id,
        fromStep: currentStep,
        whatsappContact: inquiryWhatsapp.trim(),
        question: inquiryQuestion.trim(),
      });
      setInquiryId(res.inquiryId);
      triggerHaptic('success');
      exitViewRef.current = 'inquiry_sent';
      setExitView('inquiry_sent');
    } catch (err) {
      setInquiryError(err instanceof Error ? err.message : 'Could not send question');
    } finally {
      setSubmittingInquiry(false);
    }
  };

  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const contactStepValid =
    notifMethod === 'email'
      ? notifContact.includes('@') && notifContact.trim().length >= 5
      : isNigerianPhoneComplete(notifContact);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="commitment-portal anim-fade-in">
      {/* Self-healing WebView audio element */}
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="auto"
        onPlay={() => setIsPlayingAudio(true)}
        onPlaying={() => {
          setIsPlayingAudio(true);
          if (audioRef.current && pendingSeekTimeRef.current !== null) {
            try {
              audioRef.current.currentTime = pendingSeekTimeRef.current;
              setAudioCurrentTime(pendingSeekTimeRef.current);
              pendingSeekTimeRef.current = null;
            } catch {
              // Ignore
            }
          }
        }}
        onPause={() => {
          if (!shouldBePlayingRef.current) setIsPlayingAudio(false);
        }}
        onLoadedMetadata={() => {
          if (audioRef.current && Number.isFinite(audioRef.current.duration) && audioRef.current.duration > 0) {
            setAudioDuration(audioRef.current.duration);
          }
        }}
        onTimeUpdate={() => {
          if (audioRef.current && !isScrubbing) {
            const t = audioRef.current.currentTime;
            setAudioCurrentTime(t);
            const dur = audioRef.current.duration || audioDuration || 28;
            if (!audioQualified && dur > 0 && t / dur >= 0.98) {
              setAudioQualified(true);
              void patchFunnelState(session.id, { audioQualified: true }).catch(() => {});
            }
          }
        }}
        onEnded={() => {
          shouldBePlayingRef.current = false;
          setIsPlayingAudio(false);
          setAudioCurrentTime(0);
          setAudioQualified(true);
          void patchFunnelState(session.id, { audioQualified: true }).catch(() => {});
          logFunnelTelemetry(session.id, 'completed_woman_voice_audio', 'engagement', 'final_commitment');
        }}
        onError={() => {
          isPlayPromisePendingRef.current = false;
          playPromiseRef.current = null;
          setIsPlayingAudio(false);
          if (audioRef.current) {
            try {
              audioRef.current.src = audioUrl;
              audioRef.current.load();
            } catch {
              // Ignore
            }
          }
        }}
      />

      {/* Top Navigation */}
      <div className="modal-topbar">
        {exitView === 'exit_prompt' ? (
          <div style={{ width: 70 }} aria-hidden="true" />
        ) : (
          <button
            id="modal-back-btn"
            type="button"
            className="modal-back-btn"
            onClick={handleGoBack}
          >
            <ArrowLeft size={15} />
            <span>Back</span>
          </button>
        )}

        <div className="modal-desk-label">
          <ShieldCheck size={15} color="#10b981" />
          <span>
            {exitView !== 'none'
              ? 'Project Assistance Desk'
              : `${config.companyName} · ${config.cacNumber}`}
          </span>
        </div>
      </div>

      <div className="modal-body">
        {/* EXIT VIEW 1: HAVING ISSUES? */}
        {exitView === 'exit_prompt' && (
          <div className="anim-fade-in" style={{ textAlign: 'center', paddingTop: 20 }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                margin: '0 auto 14px',
                background: 'rgba(245, 158, 11, 0.14)',
                border: '2px solid rgba(245, 158, 11, 0.35)',
                color: '#fbbf24',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <HelpCircle size={30} />
            </div>
            <h2 style={{ margin: '0 0 18px', fontSize: 24, fontWeight: 800 }}>Having issues?</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                id="exit-ask-question-btn"
                type="button"
                className="btn btn-amber btn-full"
                onClick={() => {
                  triggerHaptic('medium');
                  exitViewRef.current = 'need_help';
                  setExitView('need_help');
                }}
              >
                <HelpCircle size={18} />
                <span>Need help? Ask question</span>
              </button>
              <button
                id="exit-continue-setup-btn"
                type="button"
                className="btn btn-ghost-dark btn-full"
                onClick={handleResumeToFurthestStep}
              >
                Continue to set up
              </button>
              <button
                id="exit-leave-btn"
                type="button"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--modal-sub)',
                  fontSize: 13,
                  fontWeight: 700,
                  padding: '12px',
                }}
                onClick={handleForceClose}
              >
                Leave setup &amp; return to preview
              </button>
            </div>
          </div>
        )}

        {/* EXIT VIEW 2: ASK QUESTION FORM */}
        {exitView === 'need_help' && (
          <div className="anim-fade-in">
            <span className="step-pill amber">Pre-Activation Engineering Desk</span>
            <h2 className="modal-h1">Need help?</h2>
            <p className="modal-sub">
              Ask any question about your app, website, timeline, or how Stage-1 works. Our Lead Engineer will reply directly on WhatsApp.
            </p>
            <form onSubmit={handleSubmitInquiry}>
              <div className="field-group">
                <label className="field-label" htmlFor="inquiry-whatsapp-input">
                  Your WhatsApp Number (+234)
                </label>
                <input
                  id="inquiry-whatsapp-input"
                  className="modal-input mono"
                  type="tel"
                  inputMode="numeric"
                  placeholder="0803 860 1217"
                  value={inquiryWhatsapp}
                  onChange={(e) => setInquiryWhatsapp(sanitizeNigerianPhoneInput(e.target.value))}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="inquiry-question-input">
                  Describe your question
                </label>
                <textarea
                  id="inquiry-question-input"
                  rows={4}
                  value={inquiryQuestion}
                  onChange={(e) => setInquiryQuestion(e.target.value)}
                  placeholder="Type your question clearly here…"
                  style={{
                    width: '100%',
                    padding: 14,
                    background: 'var(--modal-card)',
                    border: '2px solid var(--modal-border)',
                    borderRadius: 13,
                    color: 'var(--modal-fg)',
                    fontSize: 14,
                    resize: 'none',
                    outline: 'none',
                  }}
                />
              </div>
              {inquiryError && (
                <p style={{ color: '#f87171', fontSize: 13, marginTop: 10 }}>{inquiryError}</p>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
                <button
                  id="submit-inquiry-btn"
                  type="submit"
                  className="btn btn-emerald btn-full"
                  disabled={submittingInquiry}
                >
                  {submittingInquiry ? (
                    <>
                      <Loader2 size={17} />
                      <span>Sending Question…</span>
                    </>
                  ) : (
                    <>
                      <span>Submit Question to Team</span>
                      <Send size={16} />
                    </>
                  )}
                </button>
                <button
                  id="cancel-inquiry-btn"
                  type="button"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--modal-sub)',
                    fontSize: 13,
                    fontWeight: 700,
                    padding: '10px',
                  }}
                  onClick={handleResumeToFurthestStep}
                >
                  Cancel &amp; Return
                </button>
              </div>
            </form>
          </div>
        )}

        {/* EXIT VIEW 3: INQUIRY SENT */}
        {exitView === 'inquiry_sent' && (
          <div className="anim-fade-in" style={{ textAlign: 'center', paddingTop: 18 }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                margin: '0 auto 14px',
                background: 'rgba(16, 185, 129, 0.16)',
                border: '2px solid rgba(16, 185, 129, 0.35)',
                color: '#34d399',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CheckCircle2 size={30} />
            </div>
            <h2 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 800 }}>Question Received</h2>
            <p className="modal-sub" style={{ maxWidth: 360, margin: '0 auto 16px' }}>
              Our engineering desk has logged your inquiry ({inquiryId ? `#${inquiryId.slice(0, 8)}` : '#LOGGED'}). You do not need to wait before finishing your Stage-1 setup.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                id="inquiry-continue-btn"
                type="button"
                className="btn btn-emerald btn-full"
                onClick={handleResumeToFurthestStep}
              >
                <span>Continue Project Setup</span>
                <ArrowRight size={17} />
              </button>
              <button
                id="inquiry-leave-btn"
                type="button"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--modal-sub)',
                  fontSize: 13,
                  fontWeight: 700,
                  padding: '10px',
                }}
                onClick={handleForceClose}
              >
                Leave setup &amp; return
              </button>
            </div>
          </div>
        )}

        {/* NORMAL FLOW STEPS */}
        {exitView === 'none' && (
          <>
            {currentStep !== 'workspace_verifying' && (
              <div className="context-banner">
                <Lock size={14} />
                <span>
                  Setting up Stage-1 access for: {triggeredFeature || projectTitle}
                </span>
              </div>
            )}

            {/* STEP 1: OWNERSHIP & TECHNICAL SETUP */}
            {currentStep === 'ownership_setup' && (
              <div>
                <div>
                  <span className={`step-pill ${isForward ? 'anim-badge-entrance' : ''}`}>
                    Step 1 of 4: Ownership &amp; Setup Mode
                  </span>
                </div>
                <div className={isForward ? 'anim-question-entrance' : ''}>
                  <h1 className="modal-h1">
                    How do you want ownership and technical setup handled?{' '}
                    <span style={{ color: '#fb923c' }}>Choose carefully.</span>
                  </h1>
                </div>

                <div className="choice-stack">
                  <button
                    id="ownership-managed-btn"
                    type="button"
                    className={`choice-card ${isForward ? 'anim-slide-left anim-delay-after-q1' : ''}`}
                    onClick={() => handleSelectOwnership('managed_business_ownership')}
                  >
                    <span className="recommended-tag">Recommended</span>
                    <div className="choice-row">
                      <div className="choice-icon">
                        <Building2 size={22} color="#34d399" />
                      </div>
                      <div>
                        <strong style={{ display: 'block', fontSize: 16 }}>
                          Full Ownership Under My Business Name
                        </strong>
                      </div>
                    </div>
                  </button>

                  <button
                    id="ownership-handover-btn"
                    type="button"
                    className={`choice-card ${isForward ? 'anim-slide-left anim-delay-after-q2' : ''}`}
                    onClick={() => handleSelectOwnership('direct_code_handover')}
                  >
                    <div className="choice-row">
                      <div className="choice-icon">
                        <Lock size={22} color="#fbbf24" />
                      </div>
                      <div>
                        <strong style={{ display: 'block', fontSize: 16 }}>
                          Direct Source Code &amp; Self-Managed Handover
                        </strong>
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2A: WORKSPACE & OWNER ENTRY */}
            {currentStep === 'workspace_entry' && (
              <div>
                <div>
                  <span className={`step-pill ${isForward ? 'anim-badge-entrance' : ''}`}>
                    Step 2 of 4: Project Ownership Record
                  </span>
                </div>
                <div className={isForward ? 'anim-question-entrance' : ''}>
                  <h1 className="modal-h1">Who should project ownership be registered under?</h1>
                </div>

                <div className={isForward ? 'anim-slide-left anim-delay-after-q1' : ''}>
                  <div className="field-group">
                    <label className="field-label" htmlFor="workspace-title-input">
                      Business / Project Title
                    </label>
                    <input
                      id="workspace-title-input"
                      type="text"
                      className="modal-input"
                      placeholder="e.g. Wrightsville Schools CBT"
                      value={projectTitle}
                      onChange={(e) => setProjectTitle(e.target.value)}
                    />
                  </div>
                </div>

                <div className={isForward ? 'anim-slide-left anim-delay-after-q2' : ''}>
                  <div className="field-group">
                    <label className="field-label" htmlFor="workspace-owner-input">
                      Owner&apos;s Full Legal Name
                    </label>
                    <input
                      id="workspace-owner-input"
                      type="text"
                      className="modal-input"
                      placeholder="e.g. Oladoja Abiola Raphael"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                    />
                  </div>
                </div>

                {projectTitle.trim().length >= 2 && ownerName.trim().length >= 2 && (
                  <div className="anim-slide-up" style={{ marginTop: 20 }}>
                    <button
                      id="verify-workspace-btn"
                      type="button"
                      className="btn btn-emerald btn-full"
                      onClick={handleStartWorkspaceScan}
                    >
                      <span>Verify &amp; Reserve Project File</span>
                      <ArrowRight size={18} />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* STEP 2B: 5-SECOND WORKSPACE PROVISIONING SCAN */}
            {currentStep === 'workspace_verifying' && (
              <div className="verify-scan-box anim-fade-in">
                <div className="verify-ring pulse-verify">
                  <Building2 size={34} />
                </div>
                <h2 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 800 }}>
                  Reserving Project Workspace…
                </h2>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--modal-sub)' }}>
                  Binding ownership &amp; Stage-1 engineering modules for {projectTitle}
                </p>

                <div className="scan-stages">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#cbd5e1' }}>
                    <Loader2 size={16} color="#34d399" />
                    <span>Allocating project reference #{session.referenceCode}…</span>
                  </div>
                  {verificationStage >= 2 && (
                    <div
                      className="anim-fade-in"
                      style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#34d399' }}
                    >
                      <CheckCircle2 size={16} />
                      <span>Front hub &amp; modules bound ({projectTitle})</span>
                    </div>
                  )}
                  {verificationStage >= 3 && (
                    <div
                      className="anim-fade-in"
                      style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#34d399' }}
                    >
                      <CheckCircle2 size={16} />
                      <span>Owner record verified!</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 2C: ENDOWMENT TROPHY CARD */}
            {currentStep === 'workspace_confirm' && (
              <div>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    background: 'rgba(16, 185, 129, 0.16)',
                    color: '#34d399',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 14,
                  }}
                >
                  <CheckCircle2 size={26} />
                </div>

                <div className={isForward ? 'anim-slide-left anim-delay-100' : ''}>
                  <span className="step-pill">WORKSPACE &amp; OWNERSHIP RESERVED</span>
                  <h1 className="modal-h1">Project File Confirmed</h1>
                </div>

                <div className={`trophy-card ${isForward ? 'anim-slide-left anim-delay-300' : ''}`}>
                  <div>
                    <span className="field-label">Registered Project Owner</span>
                    <p className="trophy-owner-name">{ownerName}</p>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 12,
                      paddingTop: 12,
                      borderTop: '1px solid var(--modal-border)',
                    }}
                  >
                    <div>
                      <span className="field-label">System Title</span>
                      <div style={{ fontSize: 14, fontWeight: 700, marginTop: 3 }}>{projectTitle}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className="field-label">Ref Code</span>
                      <div className="mono" style={{ fontSize: 14, fontWeight: 800, marginTop: 3 }}>
                        #{session.referenceCode}
                      </div>
                    </div>
                  </div>
                  <div className="trophy-lock-bar">
                    <Lock size={15} />
                    <span>Stage-1 Working Build &amp; Ownership Held Under This Name</span>
                  </div>
                </div>

                <div
                  className={isForward ? 'anim-slide-up anim-delay-500' : ''}
                  style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 8 }}
                >
                  <button
                    id="confirm-workspace-btn"
                    type="button"
                    className="btn btn-emerald btn-full"
                    onClick={() => {
                      triggerHaptic('medium');
                      advanceToStep('notif_select');
                    }}
                  >
                    <span>Confirm Ownership Details</span>
                    <ArrowRight size={18} />
                  </button>
                  <button
                    id="edit-workspace-btn"
                    type="button"
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--modal-sub)',
                      fontSize: 13,
                      fontWeight: 700,
                      padding: '10px',
                    }}
                    onClick={() => {
                      setNavDirection('back');
                      currentStepRef.current = 'workspace_entry';
                      setCurrentStep('workspace_entry');
                    }}
                  >
                    Change / Edit Name or Title
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3A: DELIVERY CHANNEL */}
            {currentStep === 'notif_select' && (
              <div>
                <div>
                  <span className={`step-pill ${isForward ? 'anim-badge-entrance' : ''}`}>
                    Step 3 of 4: Direct Engineer Line
                  </span>
                </div>
                <div className={isForward ? 'anim-question-entrance' : ''}>
                  <h1 className="modal-h1">
                    Where should your Senior Engineer send your live Stage-1 working link?
                  </h1>
                </div>

                <div className="choice-stack">
                  <button
                    id="notif-whatsapp-btn"
                    type="button"
                    className={`choice-card ${isForward ? 'anim-slide-left anim-delay-after-q1' : ''}`}
                    onClick={() => handleSelectNotifMethod('whatsapp')}
                  >
                    <span className="recommended-tag">Recommended</span>
                    <div className="choice-row">
                      <div className="choice-icon" style={{ background: 'rgba(16, 185, 129, 0.16)' }}>
                        <MessageSquare size={22} color="#34d399" />
                      </div>
                      <strong style={{ fontSize: 16 }}>WhatsApp Notification</strong>
                    </div>
                  </button>

                  <button
                    id="notif-sms-btn"
                    type="button"
                    className={`choice-card ${isForward ? 'anim-slide-left anim-delay-after-q2' : ''}`}
                    onClick={() => handleSelectNotifMethod('sms')}
                  >
                    <div className="choice-row">
                      <div className="choice-icon" style={{ background: 'rgba(59, 130, 246, 0.16)' }}>
                        <Smartphone size={22} color="#60a5fa" />
                      </div>
                      <strong style={{ fontSize: 16 }}>Standard SMS Text Message</strong>
                    </div>
                  </button>

                  <button
                    id="notif-email-btn"
                    type="button"
                    className={`choice-card ${isForward ? 'anim-slide-left anim-delay-after-q3' : ''}`}
                    onClick={() => handleSelectNotifMethod('email')}
                  >
                    <div className="choice-row">
                      <div className="choice-icon" style={{ background: 'rgba(245, 158, 11, 0.16)' }}>
                        <Mail size={22} color="#fbbf24" />
                      </div>
                      <strong style={{ fontSize: 16 }}>Official Email Address</strong>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3B: CONTACT INPUT (10/11-DIGIT NIGERIAN FIX + INSTANT DB SAVE) */}
            {currentStep === 'notif_input' && (
              <div>
                <span className="step-pill">Step 3 of 4: Contact Line</span>
                <h1 className="modal-h1">
                  Enter your{' '}
                  {notifMethod === 'email' ? 'email address' : `${notifMethod.toUpperCase()} number`}
                </h1>

                <div className="field-group">
                  <label className="field-label" htmlFor="notif-contact-input">
                    {notifMethod === 'email' ? 'Email Address' : 'Nigerian Phone Number (+234)'}
                  </label>
                  {notifMethod === 'email' ? (
                    <input
                      id="notif-contact-input"
                      type="email"
                      className="modal-input"
                      placeholder="youremail@company.com"
                      value={notifContact}
                      onChange={(e) => setNotifContact(e.target.value)}
                    />
                  ) : (
                    <div className="phone-input-wrap">
                      <span className="phone-prefix">+234</span>
                      <input
                        id="notif-contact-input"
                        type="tel"
                        inputMode="numeric"
                        className="phone-input"
                        placeholder="0803 860 1217"
                        value={notifContact}
                        onChange={(e) => {
                          const val = sanitizeNigerianPhoneInput(e.target.value);
                          setNotifContact(val);
                          if (isNigerianPhoneComplete(val)) {
                            e.currentTarget.blur();
                            (document.activeElement as HTMLElement | null)?.blur?.();
                            triggerHaptic('accountFilled');
                          }
                        }}
                      />
                    </div>
                  )}
                </div>

                <div style={{ marginTop: 20 }}>
                  <button
                    id="submit-notif-btn"
                    type="button"
                    className="btn btn-emerald btn-full"
                    disabled={!contactStepValid}
                    onClick={handleSubmitNotifContact}
                  >
                    <span>Continue</span>
                    <ArrowRight size={18} />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3C: 3-SECOND DELAYED CONFIRMATION */}
            {currentStep === 'notif_confirm' && (
              <div>
                <div
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 14,
                    background: 'rgba(245, 158, 11, 0.16)',
                    color: '#fbbf24',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 14,
                  }}
                >
                  <AlertCircle size={28} />
                </div>
                <span className="field-label" style={{ color: '#fbbf24' }}>
                  Important Confirmation
                </span>
                <h1 className="modal-h1">Please confirm: Is this detail 100% correct?</h1>

                <div
                  style={{
                    marginTop: 18,
                    padding: 18,
                    borderRadius: 16,
                    background: 'var(--modal-card)',
                    border: '1px solid var(--modal-border)',
                  }}
                >
                  <span className="field-label">
                    {notifMethod === 'email' ? 'Delivery Email' : `${notifMethod.toUpperCase()} Line`}
                  </span>
                  <p
                    className="mono"
                    style={{
                      margin: '6px 0 0',
                      fontSize: notifMethod === 'email' && notifContact.length > 22 ? 15 : 20,
                      fontWeight: 800,
                      color: '#ffffff',
                      wordBreak: 'break-all',
                    }}
                  >
                    {notifMethod === 'email'
                      ? notifContact
                      : formatNigerianPhoneDisplay(notifContact)}
                  </p>
                </div>

                <div
                  className={isForward ? 'anim-confirm-btn-reveal' : ''}
                  style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 10 }}
                >
                  <button
                    id="confirm-notif-btn"
                    type="button"
                    className="btn btn-emerald btn-full"
                    onClick={handleConfirmNotifContact}
                  >
                    <span>Yes, Confirm &amp; Proceed</span>
                    <ArrowRight size={18} />
                  </button>
                  <button
                    id="edit-notif-btn"
                    type="button"
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--modal-sub)',
                      fontSize: 13,
                      fontWeight: 700,
                      padding: '10px',
                    }}
                    onClick={() => {
                      setNavDirection('back');
                      currentStepRef.current = 'notif_input';
                      setCurrentStep('notif_input');
                    }}
                  >
                    Change / Edit Line
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4B: WOMAN'S VOICE AUDIO GATE + ANCHOR PRICE CARD + KORAPAY */}
            {currentStep === 'final_commitment' && (
              <div>
                <span className="step-pill amber">
                  Final Step: Stage-1 Working Build &amp; Engineer Assignment
                </span>
                <h1 className="modal-h1">Start your working Stage-1 system</h1>

                {config.audioEnabled && (
                  <div className={`audio-card ${audioHighlight ? 'highlight' : ''}`}>
                    <button
                      id="toggle-explainer-audio-btn"
                      type="button"
                      className="audio-play-btn"
                      onClick={handleToggleAudio}
                      aria-label={isPlayingAudio ? 'Pause quick note' : 'Play quick note'}
                    >
                      {isPlayingAudio ? <Pause size={20} /> : <Play size={20} />}
                    </button>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: 12,
                          fontWeight: 700,
                          marginBottom: 4,
                        }}
                      >
                        <Volume2 size={14} color="#34d399" />
                        <span>Listen to this quick note first</span>
                      </div>
                      <input
                        id="explainer-audio-slider"
                        type="range"
                        className="audio-range"
                        min={0}
                        max={audioDuration || 28}
                        step={0.1}
                        value={Math.min(audioCurrentTime, audioDuration || 28)}
                        onPointerDown={() => setIsScrubbing(true)}
                        onPointerUp={(e) => {
                          setIsScrubbing(false);
                          const val = parseFloat((e.target as HTMLInputElement).value);
                          safelyApplyTime(val);
                          if (!audioQualified && audioDuration > 0 && val / audioDuration >= 0.98) {
                            setAudioQualified(true);
                          }
                        }}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          setIsScrubbing(true);
                          setAudioCurrentTime(val);
                          safelyApplyTime(val);
                        }}
                        aria-label="Audio progress"
                      />
                      <div
                        className="mono"
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: 10,
                          color: 'var(--modal-sub)',
                        }}
                      >
                        <span>{formatTime(audioCurrentTime)}</span>
                        <span>{formatTime(audioDuration)}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Dynamic Anchor Pricing Card */}
                <div className="anchor-card">
                  <div className="anchor-price-row">
                    {hasAnchorDiscount ? (
                      <span className="price-old">₦{anchorFee.toLocaleString()}</span>
                    ) : (
                      <span className="step-pill">AI-Subsidized Setup</span>
                    )}
                    <span className="price-new">₦{fee.toLocaleString()}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#ffffff' }}>
                    AI-subsidized Stage-1 Working System Setup — you only pay ₦{fee.toLocaleString()} today (100% deducted from your main build).
                  </p>
                  <div className="amber-notice">
                    <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      Active Session Notice: Completing setup now permanently locks your generated preview, project specification, and assigns Senior Engineer {config.leadEngineerName} before this temporary staging session expires.
                    </span>
                  </div>
                </div>

                {/* Verified Summary Receipt */}
                <div className="receipt-summary-card">
                  <div className="receipt-row">
                    <span>Registered Owner:</span>
                    <strong>{ownerName.toUpperCase() || projectTitle}</strong>
                  </div>
                  <div className="receipt-row">
                    <span>Delivery Channel:</span>
                    <strong>
                      {notifMethod.toUpperCase()} (
                      {notifMethod === 'email' ? notifContact : maskNigerianPhone(notifContact)})
                    </strong>
                  </div>
                </div>

                {/* CTA Gate */}
                <div style={{ marginTop: 16 }}>
                  {!config.audioEnabled || audioQualified ? (
                    <button
                      id="final-pay-cta-btn"
                      type="button"
                      className="btn btn-emerald btn-full explainer-btn-unlock"
                      style={{ minHeight: 58, fontSize: 16 }}
                      disabled={paymentBusy}
                      onClick={handleStartPayment}
                    >
                      {paymentBusy ? (
                        <>
                          <Loader2 size={19} />
                          <span>Opening Secure Checkout…</span>
                        </>
                      ) : (
                        <>
                          <span>I Agree &amp; Start My Working System (₦{fee.toLocaleString()})</span>
                          <ArrowRight size={18} />
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      id="locked-audio-cta-btn"
                      type="button"
                      className="locked-audio-cta"
                      onClick={handleLockedBottomTap}
                    >
                      <Volume2 size={17} />
                      <span>
                        {isPlayingAudio
                          ? 'Listening to quick note above…'
                          : 'Tap here to listen to the quick note above'}
                      </span>
                    </button>
                  )}
                </div>

                {paymentStatusNote && (
                  <p style={{ fontSize: 12, color: '#fbbf24', marginTop: 10, lineHeight: 1.45 }}>
                    {paymentStatusNote}
                  </p>
                )}

                {/* Backup Direct Transfer & Receipt Upload Sheet */}
                {showTransferSheet && (
                  <div className="transfer-sheet anim-fade-in">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 14, color: '#fbbf24' }}>
                        Complete ₦{fee.toLocaleString()} Transfer &amp; Upload Receipt
                      </strong>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--modal-sub)' }}>
                        {activePayReference || `#${session.referenceCode}`}
                      </span>
                    </div>

                    <div
                      style={{
                        padding: 12,
                        borderRadius: 12,
                        background: 'var(--modal-muted)',
                        fontSize: 13,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div>
                        <span style={{ color: 'var(--modal-sub)', fontSize: 11 }}>Bank: </span>
                        <strong>{config.fallbackBankName}</strong>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div>
                          <span style={{ color: 'var(--modal-sub)', fontSize: 11 }}>Account No: </span>
                          <strong className="mono" style={{ fontSize: 16 }}>
                            {config.fallbackAccountNumber}
                          </strong>
                        </div>
                        <button
                          id="copy-fallback-account-btn"
                          type="button"
                          className="btn btn-ghost-dark"
                          style={{ minHeight: 32, padding: '4px 10px', fontSize: 11 }}
                          onClick={() => {
                            void navigator.clipboard?.writeText(config.fallbackAccountNumber);
                            setCopiedAccount(true);
                            setTimeout(() => setCopiedAccount(false), 1800);
                          }}
                        >
                          {copiedAccount ? <Check size={13} /> : <Copy size={13} />}
                          <span>{copiedAccount ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                      <div>
                        <span style={{ color: 'var(--modal-sub)', fontSize: 11 }}>Account Name: </span>
                        <strong>{config.fallbackAccountName}</strong>
                      </div>
                    </div>

                    <form onSubmit={handleUploadProof} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <label className="field-label" htmlFor="upload-receipt-input">
                        Upload Transfer Screenshot or PDF Receipt
                      </label>
                      <input
                        id="upload-receipt-input"
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                        style={{ fontSize: 12, color: 'var(--modal-fg)' }}
                      />
                      <button
                        id="submit-receipt-btn"
                        type="submit"
                        className="btn btn-emerald btn-full"
                        disabled={!proofFile || uploadingProof}
                      >
                        {uploadingProof ? (
                          <>
                            <Loader2 size={16} />
                            <span>Confirming Receipt…</span>
                          </>
                        ) : (
                          <>
                            <Upload size={16} />
                            <span>Submit Receipt &amp; Open Kickoff Room</span>
                          </>
                        )}
                      </button>
                    </form>

                    {hasLiveKorapayKey && activePayReference && (
                      <button
                        id="reverify-korapay-btn"
                        type="button"
                        className="btn btn-primary btn-full"
                        style={{ fontSize: 13, minHeight: 44 }}
                        disabled={paymentBusy}
                        onClick={handleReverifyKorapayPayment}
                      >
                        <RefreshCw size={15} />
                        <span>I Already Paid — Re-Verify Korapay Transfer</span>
                      </button>
                    )}

                    {!hasLiveKorapayKey && isLocalHost && (
                      <button
                        id="sandbox-confirm-pay-btn"
                        type="button"
                        className="btn btn-ghost-dark btn-full"
                        style={{ fontSize: 12, minHeight: 40 }}
                        disabled={paymentBusy}
                        onClick={handleSandboxDevConfirm}
                      >
                        [Local Dev Test Mode] Simulate Instant Korapay ₦{fee.toLocaleString()} Success
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div className="modal-footer-security">
        <Lock size={13} />
        <span>
          {config.companyName} ({config.cacNumber}) · 256-Bit Encrypted Korapay Checkout
        </span>
      </div>
    </div>,
    document.body
  );
}
