import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileCheck2,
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
  isSessionNotFoundError,
  logFunnelTelemetry,
  patchFunnelState,
  saveCurrentSessionId,
  savePaidProject,
  saveStep4Progress,
  submitExitInquiry,
  uploadPaymentProofFile,
  verifyPaymentTransaction,
  writeActiveModalSnapshot,
} from '../lib/api';
import { pickHighestCommitmentStep } from '../lib/flowHistoryLadder';
import {
  pickBestPlayableAudioUrl,
  preloadGeoAudio,
  resolveGeoAudioSources,
} from '../lib/geoAudio';
import { triggerHaptic } from '../lib/haptics';
import { closeKorapayModal, openKorapayModal } from '../lib/korapayCheckout';
import {
  trackMetaAddToCart,
  trackMetaInitiateCheckout,
  trackMetaLead,
  trackMetaPurchase,
} from '../lib/metaPixel';
import { useScrollDepthTracker } from '../lib/telemetry';
import {
  formatPhoneDisplay,
  getDefaultDialCode,
  isNigerianPhoneComplete,
  isValidInternationalOrNgPhone,
  maskPhoneDisplay,
  sanitizeNigerianPhoneInput,
} from '../lib/phoneUtils';
import {
  LAUNCH_TIMELINE_OPTIONS,
  formatMoney,
  getLocalizedStage4Pricing,
} from '../lib/stage4Pricing';
import { EngineeringMotionMark } from './BlueprintWireframeIcons';

type NormalCommitmentStep = Exclude<
  CommitmentStep,
  'exit_prompt' | 'need_help' | 'inquiry_sent'
>;

function getProgressMeta(step: CommitmentStep): { label: string; percent: number } {
  switch (step) {
    case 'ownership_setup':
      return { label: 'STEP 1 OF 6', percent: 15 };
    case 'workspace_entry':
      return { label: 'STEP 2 OF 6', percent: 35 };
    case 'workspace_verifying':
    case 'workspace_confirm':
      return { label: 'PROJECT FILE', percent: 35 };
    case 'notif_select':
    case 'notif_input':
    case 'notif_confirm':
      return { label: 'STEP 3 OF 6', percent: 55 };
    case 'launch_timeline':
      return { label: 'STEP 4 OF 6', percent: 70 };
    case 'budget_select':
      return { label: 'STEP 5 OF 6', percent: 85 };
    case 'final_commitment':
    default:
      return { label: 'FINAL REVIEW', percent: 100 };
  }
}

interface ProjectCommitmentModalProps {
  open: boolean;
  session: ProjectSessionDTO;
  config: PublicPlatformConfig;
  initialStep?: CommitmentStep;
  initialExitView?: ExitView;
  triggeredFeature: string;
  onClose: () => void;
  onSessionUpdated: (updated: ProjectSessionDTO) => void;
  onSessionMissing?: () => void;
  registerBackHandler?: (handler: (() => void) | null) => void;
  onStepChange?: (step: CommitmentStep, maxVisitedStep: CommitmentStep) => void;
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
  onSessionMissing,
  registerBackHandler,
  onStepChange,
}: ProjectCommitmentModalProps) {
  const navigate = useNavigate();

  const safeInitialStep: NormalCommitmentStep =
    initialStep === 'exit_prompt' ||
    initialStep === 'need_help' ||
    initialStep === 'inquiry_sent'
      ? 'ownership_setup'
      : initialStep;

  const [currentStep, setCurrentStep] = useState<NormalCommitmentStep>(safeInitialStep);
  const currentStepRef = useRef<NormalCommitmentStep>(safeInitialStep);

  const [exitView, setExitView] = useState<ExitView>(initialExitView);
  const exitViewRef = useRef<ExitView>(initialExitView);

  const [navDirection, setNavDirection] = useState<'forward' | 'back'>('forward');
  const isForward = navDirection === 'forward';
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const [tappedChoiceKey, setTappedChoiceKey] = useState<string | null>(null);
  const tapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
      }
    };
  }, []);

  const syncFunnelInBackground = useCallback(
    (sessionId: string, patchPayload: Parameters<typeof patchFunnelState>[1]) => {
      const latest = sessionRef.current;
      const mergedMaxVisited = patchPayload.maxVisitedStep
        ? pickHighestCommitmentStep(
            latest.maxVisitedStep,
            patchPayload.maxVisitedStep as CommitmentStep
          ) || (patchPayload.maxVisitedStep as CommitmentStep)
        : latest.maxVisitedStep;

      const optimisticSession: ProjectSessionDTO = {
        ...latest,
        ...(patchPayload.triggeredFeature !== undefined
          ? { triggeredFeature: patchPayload.triggeredFeature }
          : {}),
        ...(patchPayload.ownershipMode !== undefined
          ? { ownershipMode: patchPayload.ownershipMode }
          : {}),
        ...(patchPayload.projectTitle !== undefined
          ? { projectTitle: patchPayload.projectTitle }
          : {}),
        ...(patchPayload.ownerName !== undefined ? { ownerName: patchPayload.ownerName } : {}),
        ...(patchPayload.notifMethod !== undefined
          ? { notifMethod: patchPayload.notifMethod }
          : {}),
        ...(patchPayload.notifContact !== undefined
          ? { notifContact: patchPayload.notifContact }
          : {}),
        ...(patchPayload.notifDisplay !== undefined
          ? { notifDisplay: patchPayload.notifDisplay }
          : {}),
        ...(patchPayload.contactCaptured !== undefined
          ? { contactCaptured: patchPayload.contactCaptured }
          : {}),
        ...(patchPayload.funnelStep !== undefined
          ? { funnelStep: patchPayload.funnelStep as CommitmentStep }
          : {}),
        ...(mergedMaxVisited !== undefined ? { maxVisitedStep: mergedMaxVisited } : {}),
        ...(patchPayload.launchTimeline !== undefined
          ? { launchTimeline: patchPayload.launchTimeline }
          : {}),
        ...(patchPayload.budgetRange !== undefined
          ? { budgetRange: patchPayload.budgetRange }
          : {}),
        ...(patchPayload.audioQualified !== undefined
          ? { audioQualified: patchPayload.audioQualified }
          : {}),
      };

      onSessionUpdated(optimisticSession);

      void patchFunnelState(sessionId, patchPayload)
        .then((res) => {
          if (res?.session) onSessionUpdated(res.session);
        })
        .catch((err) => {
          if (isSessionNotFoundError(err)) {
            onSessionMissing?.();
            return;
          }
          window.setTimeout(() => {
            void patchFunnelState(sessionId, patchPayload)
              .then((res) => {
                if (res?.session) onSessionUpdated(res.session);
              })
              .catch((retryErr) => {
                if (isSessionNotFoundError(retryErr)) {
                  onSessionMissing?.();
                }
              });
          }, 1200);
        });
    },
    [onSessionUpdated, onSessionMissing]
  );

  const runTactileChoiceTap = useCallback(
    (choiceKey: string, applyImmediateState: () => void, advance: () => void) => {
      if (tapTimerRef.current !== null) return;
      setTappedChoiceKey(choiceKey);
      applyImmediateState();
      tapTimerRef.current = window.setTimeout(() => {
        tapTimerRef.current = null;
        setTappedChoiceKey(null);
        advance();
      }, 140);
    },
    []
  );
  const maxVisitedStepRef = useRef<CommitmentStep>(
    pickHighestCommitmentStep(session.maxVisitedStep, session.funnelStep, safeInitialStep) ||
      safeInitialStep
  );

  const visitorCountry = (session.visitorCountry || 'NG').trim().toUpperCase() || 'NG';
  const isNgMarket = visitorCountry === 'NG';
  const defaultDialCode = getDefaultDialCode(visitorCountry);
  const pricing = getLocalizedStage4Pricing(visitorCountry, config.commitmentFee || 5000);

  const isAuditTrack =
    session.extractedSpec?.scopingTrack === 'audit_nda' ||
    Boolean(session.previewHtml?.includes('ALIAX_AUDIT_BRIEF'));
  const rawInitialTitle =
    session.projectTitle ||
    session.extractedSpec.businessName ||
    session.extractedSpec.projectTitle ||
    '';
  const cleanedInitialTitle =
    isAuditTrack &&
    /^(?:custom (?:mobile app|business website|website)|website & mobile app platform|confidential engineering audit)$/i.test(
      rawInitialTitle.trim()
    )
      ? ''
      : rawInitialTitle;

  // Beat 1-5 User Inputs
  const [ownershipMode, setOwnershipMode] = useState<OwnershipMode | null>(
    session.ownershipMode || null
  );
  const [projectTitle, setProjectTitle] = useState(cleanedInitialTitle);
  const [ownerName, setOwnerName] = useState(session.ownerName || '');
  const [verificationStage, setVerificationStage] = useState(1);

  const [notifMethod, setNotifMethod] = useState<NotifMethod>(session.notifMethod || 'whatsapp');
  const [notifContact, setNotifContact] = useState(session.notifContact || '');
  const [editingContactFromConfirm, setEditingContactFromConfirm] = useState(false);
  const [launchTimeline, setLaunchTimeline] = useState(session.launchTimeline || '');
  const [budgetRange, setBudgetRange] = useState(session.budgetRange || '');
  const hasEarlyContact = Boolean(session.contactCaptured && notifContact.trim());

  // Beat 6 Voice Note Gate
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playPromiseRef = useRef<Promise<void> | null>(null);
  const isPlayPromisePendingRef = useRef(false);
  const shouldBePlayingRef = useRef(false);
  const pendingSeekTimeRef = useRef<number | null>(null);
  const scrubTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(65);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [audioQualified, setAudioQualified] = useState(Boolean(session.audioQualified));
  const [audioHighlight, setAudioHighlight] = useState(false);
  const [audioNudgeText, setAudioNudgeText] = useState('');
  const portalRef = useRef<HTMLDivElement>(null);
  const audioMilestonesRef = useRef<Set<number>>(new Set());
  const audioQualifiedRef = useRef(Boolean(session.audioQualified));
  const completedVoiceLoggedRef = useRef(false);

  useEffect(() => {
    audioQualifiedRef.current = Boolean(session.audioQualified);
    completedVoiceLoggedRef.current = false;
    audioMilestonesRef.current = new Set();
  }, [session.id, session.audioQualified]);

  useScrollDepthTracker(
    open ? session.id : null,
    exitView !== 'none' ? exitView : currentStep,
    portalRef
  );

  // Payment & Proof Fallback States
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentStatusNote, setPaymentStatusNote] = useState('');
  const [showTransferSheet, setShowTransferSheet] = useState(false);
  const [showPostKorapayStrip, setShowPostKorapayStrip] = useState(false);
  const [activePayReference, setActivePayReference] = useState(session.korapayReference || '');
  const [activePayCurrency, setActivePayCurrency] = useState<string>(
    session.paymentCurrency || pricing.currency
  );
  const [activePayAmount, setActivePayAmount] = useState<number>(
    session.paymentAmount > 0 ? session.paymentAmount : pricing.commitmentAmount
  );
  const [hasLiveKorapayKey, setHasLiveKorapayKey] = useState(config.hasLiveKorapayKey);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const transferSheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showTransferSheet) return;
    const timer = window.setTimeout(() => {
      transferSheetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
    return () => window.clearTimeout(timer);
  }, [showTransferSheet]);

  // Exit-Intent Inquiry
  const [inquiryWhatsapp, setInquiryWhatsapp] = useState(session.notifContact || '');
  const [inquiryQuestion, setInquiryQuestion] = useState('');
  const [inquiryId, setInquiryId] = useState<string | null>(null);
  const [inquiryError, setInquiryError] = useState('');

  const audioSources = resolveGeoAudioSources(session.visitorCountry, config.audioUrl);
  const audioUrl = pickBestPlayableAudioUrl(audioSources);

  useEffect(() => {
    currentStepRef.current = currentStep;
    exitViewRef.current = exitView;
  }, [currentStep, exitView]);

  useEffect(() => {
    logFunnelTelemetry(session.id, 'opened_commitment_modal', 'engagement', safeInitialStep, {
      triggeredFeature,
      visitorCountry,
      currency: pricing.currency,
    });
  }, [session.id, safeInitialStep, triggeredFeature, visitorCountry, pricing.currency]);

  useEffect(() => {
    preloadGeoAudio(session.visitorCountry, config.audioUrl);
    if (open && audioRef.current) {
      try {
        audioRef.current.load();
      } catch {
        // Ignore WebView preload blocks
      }
    }
  }, [open, session.visitorCountry, config.audioUrl, audioSources.primary, audioSources.fallback]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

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
      launchTimeline,
      budgetRange,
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
    launchTimeline,
    budgetRange,
  ]);

  useEffect(() => {
    if (open) {
      saveStep4Progress({
        sessionId: session.id,
        slug: session.slug,
        projectTitle: projectTitle || session.projectTitle,
        ownerName,
        notifMethod,
        notifContact,
        notifDisplay: notifContact
          ? notifMethod === 'email'
            ? notifContact
            : formatPhoneDisplay(notifContact, visitorCountry)
          : '',
        launchTimeline,
        budgetRange,
        step: maxVisitedStepRef.current,
        maxVisitedStep: maxVisitedStepRef.current,
        timestamp: Date.now(),
      });
    }
  }, [
    open,
    currentStep,
    session.id,
    session.slug,
    session.projectTitle,
    projectTitle,
    ownerName,
    notifMethod,
    notifContact,
    launchTimeline,
    budgetRange,
    visitorCountry,
  ]);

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

  useEffect(() => {
    if (!open) return;
    maxVisitedStepRef.current =
      pickHighestCommitmentStep(maxVisitedStepRef.current, safeInitialStep) || safeInitialStep;
    onStepChange?.(safeInitialStep, maxVisitedStepRef.current);
  }, [open, safeInitialStep, onStepChange]);

  const advanceToStep = useCallback(
    (nextStep: NormalCommitmentStep) => {
      maxVisitedStepRef.current =
        pickHighestCommitmentStep(maxVisitedStepRef.current, nextStep) || nextStep;
      setNavDirection('forward');
      currentStepRef.current = nextStep;
      setCurrentStep(nextStep);
      onStepChange?.(nextStep, maxVisitedStepRef.current);
      logFunnelTelemetry(session.id, `viewed_step_${nextStep}`, 'funnel_step', nextStep);
    },
    [onStepChange, session.id]
  );

  const getPreviousStep = useCallback(
    (step: NormalCommitmentStep): NormalCommitmentStep | 'exit' => {
      const hasWorkspace = Boolean(ownerName.trim());
      const hasContact = Boolean(notifContact.trim().length >= 5);
      switch (step) {
        case 'final_commitment':
          return 'budget_select';
        case 'budget_select':
          return 'launch_timeline';
        case 'launch_timeline':
          return hasEarlyContact
            ? hasWorkspace
              ? 'workspace_confirm'
              : 'workspace_entry'
            : hasContact
            ? 'notif_confirm'
            : 'notif_input';
        case 'notif_confirm':
          return 'notif_input';
        case 'notif_input':
          return editingContactFromConfirm && hasWorkspace ? 'workspace_confirm' : 'notif_select';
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
    [ownerName, notifContact, hasEarlyContact, editingContactFromConfirm]
  );

  const handleForceClose = useCallback(() => {
    triggerHaptic('light');
    writeActiveModalSnapshot(null);
    safePauseAudio();
    onClose();
  }, [onClose, safePauseAudio]);

  const handleResumeToFurthestStep = useCallback(() => {
    triggerHaptic('medium');
    safePauseAudio();
    let target: NormalCommitmentStep =
      maxVisitedStepRef.current === 'exit_prompt' ||
      maxVisitedStepRef.current === 'need_help' ||
      maxVisitedStepRef.current === 'inquiry_sent'
        ? 'ownership_setup'
        : (maxVisitedStepRef.current as NormalCommitmentStep) || 'ownership_setup';

    if (target === 'final_commitment' && !budgetRange.trim()) {
      target = launchTimeline.trim() ? 'budget_select' : 'launch_timeline';
    }
    if ((target === 'budget_select' || target === 'final_commitment') && !notifContact.trim()) {
      target = 'notif_input';
    }
    if (
      (target === 'notif_select' ||
        target === 'notif_input' ||
        target === 'notif_confirm' ||
        target === 'launch_timeline' ||
        target === 'budget_select' ||
        target === 'final_commitment') &&
      !ownerName.trim()
    ) {
      target = ownershipMode ? 'workspace_entry' : 'ownership_setup';
    }
    if (target === 'workspace_verifying') {
      target = ownerName.trim() ? 'workspace_confirm' : 'workspace_entry';
    }

    setNavDirection('forward');
    currentStepRef.current = target;
    setCurrentStep(target);
    exitViewRef.current = 'none';
    setExitView('none');
    onStepChange?.(target, maxVisitedStepRef.current);
  }, [
    budgetRange,
    launchTimeline,
    notifContact,
    onStepChange,
    ownerName,
    ownershipMode,
    safePauseAudio,
  ]);

  const performStepBack = useCallback(
    (source: 'ui' | 'hardware') => {
      // P0: If Korapay checkout overlay is open, Back closes Korapay cleanly and keeps user on final_commitment
      if (
        typeof document !== 'undefined' &&
        document.documentElement.getAttribute('data-korapay-open') === 'true'
      ) {
        closeKorapayModal();
        setPaymentBusy(false);
        setShowPostKorapayStrip(true);
        logFunnelTelemetry(
          session.id,
          'closed_korapay_via_back',
          'payment',
          currentStepRef.current,
          { source }
        );
        return;
      }

      safePauseAudio();
      triggerHaptic('light');
      const fromStep = exitViewRef.current !== 'none' ? exitViewRef.current : currentStepRef.current;

      if (exitViewRef.current === 'need_help' || exitViewRef.current === 'inquiry_sent') {
        const toStep = maxVisitedStepRef.current || currentStepRef.current;
        logFunnelTelemetry(
          session.id,
          source === 'hardware' ? 'pressed_hardware_back_in_modal' : 'clicked_ui_back_in_modal',
          'navigation',
          fromStep,
          { fromStep, toStep }
        );
        handleResumeToFurthestStep();
        return;
      }

      if (exitViewRef.current === 'exit_prompt') {
        logFunnelTelemetry(
          session.id,
          source === 'hardware' ? 'pressed_hardware_back_in_modal' : 'clicked_ui_back_in_modal',
          'navigation',
          fromStep,
          { fromStep, toStep: 'exit' }
        );
        handleForceClose();
        return;
      }

      const prevStep = getPreviousStep(currentStepRef.current);
      logFunnelTelemetry(
        session.id,
        source === 'hardware' ? 'pressed_hardware_back_in_modal' : 'clicked_ui_back_in_modal',
        'navigation',
        fromStep,
        { fromStep, toStep: prevStep }
      );
      if (prevStep === 'exit') {
        handleForceClose();
        return;
      }

      setNavDirection('back');
      currentStepRef.current = prevStep;
      setCurrentStep(prevStep);
      onStepChange?.(prevStep, maxVisitedStepRef.current);
    },
    [
      getPreviousStep,
      handleForceClose,
      handleResumeToFurthestStep,
      onStepChange,
      safePauseAudio,
      session.id,
    ]
  );

  const handleStepBack = useCallback(() => {
    performStepBack('ui');
  }, [performStepBack]);

  const handleHardwareBack = useCallback(() => {
    performStepBack('hardware');
  }, [performStepBack]);

  useEffect(() => {
    if (!open || !registerBackHandler) return;
    registerBackHandler(handleHardwareBack);
    return () => registerBackHandler(null);
  }, [open, registerBackHandler, handleHardwareBack]);

  // Beat 1: Ownership Selection
  const handleSelectOwnership = (mode: OwnershipMode) => {
    runTactileChoiceTap(
      `ownership:${mode}`,
      () => {
        triggerHaptic('medium');
        setOwnershipMode(mode);
        logFunnelTelemetry(session.id, 'selected_ownership_mode', 'funnel', 'ownership_setup', {
          mode,
        });
        syncFunnelInBackground(session.id, {
          ownershipMode: mode,
          triggeredFeature,
          funnelStep: 'workspace_entry',
          maxVisitedStep: 'workspace_entry',
        });
      },
      () => advanceToStep('workspace_entry')
    );
  };

  // Beat 2: Workspace Scan (~3.2s) -> Project File Card (100% optimistic network sync)
  const handleStartWorkspaceScan = async () => {
    const cleanTitle = projectTitle.trim() || session.projectTitle;
    const cleanOwner = ownerName.trim();
    if (!cleanTitle || cleanOwner.length < 2) return;

    triggerHaptic('heavy');
    setProjectTitle(cleanTitle);
    setOwnerName(cleanOwner);
    logFunnelTelemetry(session.id, 'submitted_project_file', 'funnel', 'workspace_entry', {
      titleLength: cleanTitle.length,
    });
    setVerificationStage(1);
    setNavDirection('forward');
    currentStepRef.current = 'workspace_verifying';
    setCurrentStep('workspace_verifying');

    setTimeout(() => {
      setVerificationStage(2);
      triggerHaptic('stagePulse');
    }, 1050);
    setTimeout(() => {
      setVerificationStage(3);
      triggerHaptic('stagePulse');
    }, 2150);

    syncFunnelInBackground(session.id, {
      projectTitle: cleanTitle,
      ownerName: cleanOwner,
      funnelStep: 'workspace_confirm',
      maxVisitedStep: 'workspace_confirm',
    });

    await new Promise<void>((resolve) => setTimeout(resolve, 3200));
    advanceToStep('workspace_confirm');
    triggerHaptic('celebration');
  };

  // Beat 3A: Delivery Channel Selection
  const handleSelectNotifMethod = (method: NotifMethod) => {
    runTactileChoiceTap(
      `notif:${method}`,
      () => {
        triggerHaptic('medium');
        setNotifMethod(method);
        logFunnelTelemetry(session.id, 'selected_contact_channel', 'funnel', 'notif_select', {
          channel: method,
        });
        if (method === 'email') {
          setNotifContact(notifContact.includes('@') ? notifContact : '');
        } else if (!isNgMarket && !notifContact.trim().startsWith('+')) {
          setNotifContact(`${defaultDialCode} `);
        } else if (notifContact.includes('@')) {
          setNotifContact('');
        }
        syncFunnelInBackground(session.id, {
          notifMethod: method,
          funnelStep: 'notif_input',
          maxVisitedStep: 'notif_input',
        });
      },
      () => advanceToStep('notif_input')
    );
  };

  // Beat 3B: Contact Input -> 100% Optimistic Instant Transition + Background DB Lead Save
  const contactStepValid =
    notifMethod === 'email'
      ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(notifContact.trim())
      : isValidInternationalOrNgPhone(notifContact, visitorCountry);

  const handleSubmitNotifContact = () => {
    if (!contactStepValid) return;

    triggerHaptic('heavy');
    const cleanContact = notifContact.trim();
    const display =
      notifMethod === 'email'
        ? cleanContact
        : formatPhoneDisplay(cleanContact, visitorCountry);

    if (notifMethod !== 'email') {
      setInquiryWhatsapp(cleanContact);
    }

    syncFunnelInBackground(session.id, {
      notifMethod,
      notifContact: cleanContact,
      notifDisplay: display,
      contactCaptured: true,
      funnelStep: 'notif_confirm',
      maxVisitedStep: 'notif_confirm',
    });

    logFunnelTelemetry(session.id, 'submitted_contact_line', 'conversion', 'notif_input', {
      channel: notifMethod,
      visitorCountry,
    });
    const resolvedTitle =
      projectTitle.trim() || session.projectTitle || session.extractedSpec?.businessName;
    trackMetaLead(
      session.id,
      session.projectType,
      resolvedTitle,
      pricing.commitmentAmount,
      pricing.currency
    );
    trackMetaAddToCart(
      session.id,
      session.projectType,
      pricing.commitmentAmount,
      pricing.currency,
      resolvedTitle
    );
    advanceToStep('notif_confirm');
  };

  // Beat 3C: Instant Contact Confirm -> Beat 4 (launch_timeline)
  const handleConfirmNotifContact = () => {
    triggerHaptic('heavy');
    logFunnelTelemetry(session.id, 'confirmed_contact_line', 'funnel', 'notif_confirm', {
      channel: notifMethod,
    });
    syncFunnelInBackground(session.id, {
      funnelStep: 'launch_timeline',
      maxVisitedStep: 'launch_timeline',
    });
    advanceToStep('launch_timeline');
  };

  // Beat 4: 1-Tap Launch Timeline -> Beat 5 (budget_select)
  const handleSelectTimeline = (timeline: string) => {
    runTactileChoiceTap(
      `timeline:${timeline}`,
      () => {
        triggerHaptic('medium');
        setLaunchTimeline(timeline);
        syncFunnelInBackground(session.id, {
          launchTimeline: timeline,
          funnelStep: 'budget_select',
          maxVisitedStep: 'budget_select',
        });
        logFunnelTelemetry(session.id, 'selected_launch_timeline', 'qualification', 'launch_timeline', {
          launchTimeline: timeline,
        });
      },
      () => advanceToStep('budget_select')
    );
  };

  // Beat 5: 1-Tap Budget Range -> Beat 6 (final_commitment)
  const handleSelectBudget = (budget: string) => {
    runTactileChoiceTap(
      `budget:${budget}`,
      () => {
        triggerHaptic('medium');
        setBudgetRange(budget);
        syncFunnelInBackground(session.id, {
          budgetRange: budget,
          funnelStep: 'final_commitment',
          maxVisitedStep: 'final_commitment',
        });
        logFunnelTelemetry(session.id, 'selected_budget_range', 'qualification', 'budget_select', {
          budgetRange: budget,
          currency: pricing.currency,
        });
      },
      () => advanceToStep('final_commitment')
    );
  };

  // Beat 6: Voice Note Controls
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
    setAudioNudgeText('');
    if (scrubTimerRef.current) clearTimeout(scrubTimerRef.current);

    if (isPlayingAudio) {
      shouldBePlayingRef.current = false;
      safePauseAudio();
      logFunnelTelemetry(session.id, 'audio_paused', 'engagement', 'final_commitment', {
        atSec: Math.round(audioCurrentTime),
      });
      return;
    }

    shouldBePlayingRef.current = true;
    if (audioRef.current.error || (!audioRef.current.currentSrc && !audioRef.current.src)) {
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
      logFunnelTelemetry(session.id, 'audio_played', 'engagement', 'final_commitment', {
        atSec: Math.round(audioCurrentTime),
      });
    } catch {
      setIsPlayingAudio(false);
    } finally {
      isPlayPromisePendingRef.current = false;
      playPromiseRef.current = null;
    }
  };

  const handleLockedBottomTap = () => {
    logFunnelTelemetry(session.id, 'tapped_locked_cta_early', 'engagement', 'final_commitment', {
      audioQualified,
    });
    setAudioHighlight(true);
    setAudioNudgeText(
      'Tap Play above to listen to the quick note from our Engineering Desk first.'
    );
    setTimeout(() => setAudioHighlight(false), 1400);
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
    (updated: ProjectSessionDTO) => {
      safePauseAudio();
      closeKorapayModal();
      onSessionUpdated(updated);
      savePaidProject(updated);
      saveCurrentSessionId(null);
      clearStep4Progress();
      writeActiveModalSnapshot(null);
      onClose();
      navigate(`/project/${updated.slug}`, { replace: true });
    },
    [navigate, onClose, onSessionUpdated, safePauseAudio]
  );

  // Launch Korapay Checkout (with safe NGN fallback if localized currency fails)
  const launchKorapayAttempt = async (forceNgn: boolean): Promise<void> => {
    const init = await initPaymentTransaction(session.id, 'bank_transfer', forceNgn);
    setActivePayReference(init.reference);
    setActivePayCurrency(init.currency || 'NGN');
    setActivePayAmount(init.amount || init.amountNgn);
    setHasLiveKorapayKey(init.hasLiveKorapayKey);

    const formattedInitAmount = formatMoney(init.amount || init.amountNgn, init.currency || 'NGN');

    if (!init.korapayPublicKey) {
      setShowTransferSheet(true);
      return;
    }

    await openKorapayModal({
      publicKey: init.korapayPublicKey,
      reference: init.reference,
      amountNgn: init.amountNgn,
      amount: init.amount,
      currency: init.currency,
      customerName: init.customerName,
      customerEmail: init.customerEmail,
      narration: init.narration,
      notificationUrl: init.notificationUrl,
      metadata: init.metadata,
      onBeforeOpen: () => {
        logFunnelTelemetry(session.id, 'korapay_modal_opened', 'payment', 'final_commitment', {
          reference: init.reference,
          currency: init.currency,
          forceNgn,
        });
      },
      onSuccess: async (data) => {
        closeKorapayModal();
        setPaymentBusy(true);
        setPaymentStatusNote(`Verifying your ${formattedInitAmount} payment...`);
        try {
          const verified = await verifyPaymentTransaction({
            sessionId: session.id,
            reference: data.reference || init.reference,
          });
          if (verified.verified && verified.session) {
            logFunnelTelemetry(
              session.id,
              'korapay_payment_verified',
              'conversion',
              'final_commitment',
              { reference: data.reference || init.reference, channel: 'korapay' }
            );
            trackMetaPurchase(
              verified.session.id,
              verified.session.paymentStatus,
              verified.session.paymentAmount > 0 ? verified.session.paymentAmount : activePayAmount,
              verified.session.paymentCurrency || activePayCurrency,
              verified.session.projectTitle || verified.session.extractedSpec?.businessName
            );
            triggerHaptic('celebration');
            void finalizeToKickoffRoom(verified.session);
          } else {
            setShowTransferSheet(true);
            setPaymentStatusNote(
              verified.message ||
                'Transfer is still settling. Click Re-Verify below or upload your receipt.'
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
          'Transfer is taking longer than 20 seconds to confirm. You can keep waiting, click Re-Verify below, or upload your transfer receipt.'
        );
      },
      onFailed: () => {
        logFunnelTelemetry(session.id, 'korapay_payment_failed', 'payment', 'final_commitment', {
          reference: init.reference,
        });
        setPaymentBusy(false);
        setShowTransferSheet(true);
        setPaymentStatusNote('Payment did not complete. Try again or use direct bank transfer.');
      },
      onUnsupportedCurrency: () => {
        if (!forceNgn && (init.currency || 'NGN') !== 'NGN') {
          logFunnelTelemetry(
            session.id,
            'korapay_currency_fallback_ngn',
            'payment',
            'final_commitment',
            { fromCurrency: init.currency, reason: 'unsupported_currency' }
          );
          setPaymentStatusNote(
            `Switching checkout to NGN (${pricing.formattedFallbackNgn}) for card and bank processing...`
          );
          void launchKorapayAttempt(true).catch(() => {
            setPaymentBusy(false);
            setShowTransferSheet(true);
            setPaymentStatusNote(
              'Checkout window encountered an issue. You can retry or complete via direct transfer below.'
            );
          });
          return;
        }
        setPaymentBusy(false);
        setShowTransferSheet(true);
      },
      onError: (err) => {
        logFunnelTelemetry(session.id, 'korapay_sdk_error', 'payment', 'final_commitment', {
          reference: init.reference,
          currency: init.currency,
          message: err instanceof Error ? err.message : String(err || 'checkout_error').slice(0, 140),
        });
        if (!forceNgn && (init.currency || 'NGN') !== 'NGN') {
          logFunnelTelemetry(
            session.id,
            'korapay_currency_fallback_ngn',
            'payment',
            'final_commitment',
            { fromCurrency: init.currency, reason: 'checkout_error' }
          );
          setPaymentStatusNote(
            `Switching checkout to NGN (${pricing.formattedFallbackNgn}) for card and bank processing...`
          );
          void launchKorapayAttempt(true).catch(() => {
            setPaymentBusy(false);
            setShowTransferSheet(true);
            setPaymentStatusNote(
              'Checkout window encountered an issue. You can retry or complete via direct transfer below.'
            );
          });
          return;
        }
        setPaymentBusy(false);
        setShowTransferSheet(true);
        setPaymentStatusNote(
          'Checkout window encountered an issue. You can retry or complete via direct transfer below.'
        );
      },
      onClose: () => {
        logFunnelTelemetry(session.id, 'korapay_modal_closed', 'payment', 'final_commitment', {
          reference: init.reference,
        });
        setPaymentBusy(false);
        setShowPostKorapayStrip(true);
      },
    });
  };

  const handleStartPayment = async () => {
    safePauseAudio();
    triggerHaptic('heavy');
    setPaymentBusy(true);
    setPaymentStatusNote('');
    logFunnelTelemetry(session.id, 'clicked_final_pay_cta', 'conversion', 'final_commitment', {
      amount: pricing.commitmentAmount,
      currency: pricing.currency,
    });
    trackMetaInitiateCheckout(
      session.id,
      activePayAmount,
      activePayCurrency,
      projectTitle.trim() || session.projectTitle || session.extractedSpec?.businessName,
      session.projectType
    );
    await flushTelemetry(session.id);

    try {
      await launchKorapayAttempt(false);
    } catch (err) {
      logFunnelTelemetry(session.id, 'korapay_sdk_error', 'payment', 'final_commitment', {
        message: err instanceof Error ? err.message.slice(0, 140) : 'korapay_init_failed',
      });
      const isNetworkOrOffline =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        (err instanceof Error && /network|fetch|offline|connect|timeout|failed/i.test(err.message));
      setShowTransferSheet(true);
      setPaymentStatusNote(
        isNetworkOrOffline
          ? 'Checkout could not connect right now. Use the Direct Bank Transfer details below to complete your setup.'
          : err instanceof Error
          ? err.message
          : 'Checkout could not connect right now. Use the Direct Bank Transfer details below to complete your setup.'
      );
    } finally {
      setPaymentBusy(false);
    }
  };

  const handleUploadProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofFile || uploadingProof) return;
    triggerHaptic('heavy');
    setUploadingProof(true);
    setPaymentStatusNote('');
    try {
      const res = await uploadPaymentProofFile(session.id, proofFile);
      if (res.uploaded && res.session) {
        logFunnelTelemetry(
          session.id,
          'uploaded_transfer_receipt',
          'conversion',
          'final_commitment',
          { fileName: proofFile.name, fileSize: proofFile.size }
        );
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
    setPaymentStatusNote('Checking latest Korapay transfer settlement status...');
    try {
      const verified = await verifyPaymentTransaction({
        sessionId: session.id,
        reference: activePayReference,
      });
      if (verified.verified && verified.session) {
        logFunnelTelemetry(
          session.id,
          'korapay_payment_verified',
          'conversion',
          'final_commitment',
          { reference: activePayReference, channel: 'korapay_reverify' }
        );
        trackMetaPurchase(
          verified.session.id,
          verified.session.paymentStatus,
          verified.session.paymentAmount > 0 ? verified.session.paymentAmount : activePayAmount,
          verified.session.paymentCurrency || activePayCurrency,
          verified.session.projectTitle || verified.session.extractedSpec?.businessName
        );
        closeKorapayModal();
        triggerHaptic('celebration');
        void finalizeToKickoffRoom(verified.session);
      } else {
        setPaymentStatusNote(
          verified.message ||
            'Transfer is still pending settlement. Wait 10 seconds or upload your receipt below.'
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
      const ref =
        activePayReference || (await initPaymentTransaction(session.id, 'sandbox_demo')).reference;
      const verified = await verifyPaymentTransaction({
        sessionId: session.id,
        reference: ref,
        sandboxDemo: true,
      });
      if (verified.verified && verified.session) {
        logFunnelTelemetry(
          session.id,
          'korapay_payment_verified',
          'conversion',
          'final_commitment',
          { reference: ref, channel: 'sandbox_demo' }
        );
        triggerHaptic('celebration');
        void finalizeToKickoffRoom(verified.session);
      }
    } catch (err) {
      setPaymentStatusNote(err instanceof Error ? err.message : 'Test confirmation failed');
    } finally {
      setPaymentBusy(false);
    }
  };

  const handleSubmitInquiry = (e: React.FormEvent) => {
    e.preventDefault();
    setInquiryError('');
    if (!inquiryQuestion.trim()) {
      setInquiryError('Please type your question first.');
      return;
    }
    if (!isValidInternationalOrNgPhone(inquiryWhatsapp, visitorCountry)) {
      setInquiryError('Please enter a valid WhatsApp number so our Senior Expert can reply.');
      return;
    }

    const inquiryPayload = {
      sessionId: session.id,
      fromStep: currentStep,
      whatsappContact: inquiryWhatsapp.trim(),
      question: inquiryQuestion.trim(),
    };

    triggerHaptic('success');
    exitViewRef.current = 'inquiry_sent';
    setExitView('inquiry_sent');

    void submitExitInquiry(inquiryPayload)
      .then((res) => {
        setInquiryId(res.inquiryId);
        logFunnelTelemetry(session.id, 'submitted_exit_inquiry', 'conversion', currentStep, {
          fromStep: currentStep,
          inquiryId: res.inquiryId,
        });
      })
      .catch(() => {
        window.setTimeout(() => {
          void submitExitInquiry(inquiryPayload)
            .then((res) => {
              setInquiryId(res.inquiryId);
              logFunnelTelemetry(session.id, 'submitted_exit_inquiry', 'conversion', currentStep, {
                fromStep: currentStep,
                inquiryId: res.inquiryId,
              });
            })
            .catch(() => {});
        }, 1200);
      });
  };

  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const progressMeta = getProgressMeta(currentStep);
  const audioProgressPct =
    audioDuration > 0 ? Math.min(100, Math.round((audioCurrentTime / audioDuration) * 100)) : 0;

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={portalRef}
      className={`commitment-portal anim-fade-in ${
        exitView === 'none' && currentStep === 'final_commitment' ? 'is-final-portal' : ''
      }`}
    >
      {/* Self-healing WebView audio element */}
      <audio
        ref={audioRef}
        src={audioSources.variant === 'custom' ? audioSources.primary : undefined}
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
          if (
            audioRef.current &&
            Number.isFinite(audioRef.current.duration) &&
            audioRef.current.duration > 0
          ) {
            setAudioDuration(audioRef.current.duration);
          }
        }}
        onTimeUpdate={() => {
          if (audioRef.current && !isScrubbing) {
            const t = audioRef.current.currentTime;
            setAudioCurrentTime(t);
            const dur = audioRef.current.duration || audioDuration || 28;
            if (dur > 0) {
              const pct = Math.round((t / dur) * 100);
              for (const m of [25, 50, 75]) {
                if (pct >= m && !audioMilestonesRef.current.has(m)) {
                  audioMilestonesRef.current.add(m);
                  logFunnelTelemetry(session.id, 'audio_milestone', 'engagement', 'final_commitment', {
                    pct: m,
                  });
                }
              }
            }
            if (!audioQualifiedRef.current && dur > 0 && t / dur >= 0.98) {
              audioQualifiedRef.current = true;
              setAudioQualified(true);
              setAudioNudgeText('');
              void patchFunnelState(session.id, { audioQualified: true }).catch(() => {});
            }
          }
        }}
        onEnded={() => {
          shouldBePlayingRef.current = false;
          setIsPlayingAudio(false);
          setAudioCurrentTime(0);
          if (!audioQualifiedRef.current) {
            audioQualifiedRef.current = true;
            void patchFunnelState(session.id, { audioQualified: true }).catch(() => {});
          }
          setAudioQualified(true);
          setAudioNudgeText('');
          if (!completedVoiceLoggedRef.current) {
            completedVoiceLoggedRef.current = true;
            logFunnelTelemetry(
              session.id,
              'completed_voice_note',
              'engagement',
              'final_commitment',
              { pct: 100 }
            );
          }
        }}
        onError={() => {
          isPlayPromisePendingRef.current = false;
          playPromiseRef.current = null;
          setIsPlayingAudio(false);
          if (audioRef.current) {
            try {
              const current = audioRef.current.currentSrc || audioRef.current.src || '';
              if (!current.endsWith(audioSources.fallback)) {
                audioRef.current.src = audioSources.fallback;
                audioRef.current.load();
              }
            } catch {
              // Ignore
            }
          }
        }}
      >
        {audioSources.variant !== 'custom' && (
          <>
            <source src={audioSources.primary} type="audio/webm; codecs=opus" />
            <source src={audioSources.fallback} type="audio/mpeg" />
          </>
        )}
      </audio>

      {/* Floating Pill Top Header */}
      <header className="stage4-header-shell">
        <div className="stage4-topbar-pill">
          <div className="stage4-topbar-left">
            {exitView === 'exit_prompt' ? (
              <span className="stage4-back-spacer" aria-hidden="true" />
            ) : (
              <button
                id="modal-back-btn"
                type="button"
                className="modal-back-btn"
                onClick={handleStepBack}
              >
                <ArrowLeft size={14} strokeWidth={2.4} />
                <span>Back</span>
              </button>
            )}
            <div className="stage4-brand-lockup">
              <img
                src="/aliax-logo.svg"
                alt="Aliax logo"
                width={26}
                height={26}
                className="stage4-logo-img"
              />
              <span className="stage4-wordmark">aliax</span>
            </div>
          </div>

          <span className="stage4-context-pill">
            <span className="stage4-status-dot" />
            <span>{exitView !== 'none' ? 'ASSISTANCE' : 'DEVELOPMENT'}</span>
          </span>
        </div>
      </header>

      <main className="modal-body">
        <div className="stage4-card">
          {/* Dark-Forest Endowed-Progress Strip */}
          {exitView === 'none' && (
            <div className="stage4-progress-head">
              <div className="stage4-progress-row">
                <span className="stage4-progress-step">{progressMeta.label}</span>
                <span className="stage4-progress-pct">{progressMeta.percent}%</span>
              </div>
              <div className="stage4-progress-track" aria-hidden="true">
                <div
                  className="stage4-progress-fill"
                  style={{ width: `${progressMeta.percent}%` }}
                />
              </div>
            </div>
          )}

          <div
            className={`stage4-card-inner ${
              exitView === 'none' && currentStep === 'final_commitment' ? 'is-final-step' : ''
            }`}
          >
            {/* EXIT VIEW 1: HAVE A QUESTION BEFORE STARTING? */}
            {exitView === 'exit_prompt' && (
              <div key="exit_prompt" className="anim-step-forward stage4-exit-center">
                <div className="stage4-exit-icon">
                  <HelpCircle size={28} />
                </div>
                <h2 className="modal-h1" style={{ marginTop: 0 }}>
                  Have a question before starting?
                </h2>
                <p className="modal-sub" style={{ maxWidth: 360, margin: '8px auto 20px' }}>
                  Your preview and project notes are saved. You can message our Senior Expert directly or continue your setup anytime.
                </p>
                <div className="stage4-btn-stack">
                  <button
                    id="exit-ask-question-btn"
                    type="button"
                    className="btn stage4-btn-primary btn-full"
                    onClick={() => {
                      triggerHaptic('medium');
                      logFunnelTelemetry(session.id, 'opened_exit_inquiry', 'engagement', currentStep, {
                        fromStep: currentStep,
                      });
                      exitViewRef.current = 'need_help';
                      setExitView('need_help');
                    }}
                  >
                    <MessageSquare size={17} />
                    <span>Message Our Senior Expert</span>
                  </button>
                  <button
                    id="exit-continue-setup-btn"
                    type="button"
                    className="btn stage4-btn-secondary btn-full"
                    onClick={handleResumeToFurthestStep}
                  >
                    Continue Setup
                  </button>
                  <button
                    id="exit-leave-btn"
                    type="button"
                    className="stage4-quiet-link"
                    onClick={handleForceClose}
                  >
                    {isAuditTrack
                      ? 'Leave setup & return to project file'
                      : 'Leave setup & return to preview'}
                  </button>
                </div>
              </div>
            )}

            {/* EXIT VIEW 2: MESSAGE SENIOR EXPERT FORM */}
            {exitView === 'need_help' && (
              <div key="need_help" className="anim-step-forward">
                <span className="step-pill">Senior Expert Desk</span>
                <h2 className="modal-h1">Message our Senior Expert</h2>
                <p className="modal-sub">
                  {isAuditTrack
                    ? `Ask anything about confidentiality, timeline, or technical review. ${config.leadEngineerName} will reply directly on WhatsApp.`
                    : `Ask anything about your project, timeline, or sample preview. ${config.leadEngineerName} will reply directly on WhatsApp.`}
                </p>
                <form onSubmit={handleSubmitInquiry}>
                  <div className="field-group">
                    <label className="field-label" htmlFor="inquiry-whatsapp-input">
                      Your WhatsApp Number ({defaultDialCode})
                    </label>
                    <input
                      id="inquiry-whatsapp-input"
                      className="modal-input mono"
                      type="tel"
                      inputMode="tel"
                      placeholder={isNgMarket ? '0803 860 1217' : `${defaultDialCode} 7911 123456`}
                      value={inquiryWhatsapp}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (isNgMarket && !raw.trim().startsWith('+')) {
                          setInquiryWhatsapp(sanitizeNigerianPhoneInput(raw));
                        } else {
                          setInquiryWhatsapp(raw);
                        }
                      }}
                    />
                  </div>
                  <div className="field-group">
                    <label className="field-label" htmlFor="inquiry-question-input">
                      Your question
                    </label>
                    <textarea
                      id="inquiry-question-input"
                      rows={4}
                      className="stage4-textarea"
                      value={inquiryQuestion}
                      onChange={(e) => setInquiryQuestion(e.target.value)}
                      placeholder={
                        isAuditTrack
                          ? 'Ask anything about confidentiality, timeline, or technical review...'
                          : 'Type your question clearly here...'
                      }
                    />
                  </div>
                  {inquiryError && <p className="stage4-error-text">{inquiryError}</p>}
                  <div className="stage4-btn-stack" style={{ marginTop: 18 }}>
                    <button
                      id="submit-inquiry-btn"
                      type="submit"
                      className="btn stage4-btn-primary btn-full"
                    >
                      <span>Send to Senior Expert</span>
                      <Send size={16} />
                    </button>
                    <button
                      id="cancel-inquiry-btn"
                      type="button"
                      className="stage4-quiet-link"
                      onClick={handleResumeToFurthestStep}
                    >
                      Back to Setup
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* EXIT VIEW 3: INQUIRY SENT */}
            {exitView === 'inquiry_sent' && (
              <div key="inquiry_sent" className="anim-step-forward stage4-exit-center">
                <div className="stage4-success-icon">
                  <CheckCircle2 size={28} />
                </div>
                <h2 className="modal-h1" style={{ marginTop: 0 }}>
                  Question Received
                </h2>
                <p className="modal-sub" style={{ maxWidth: 360, margin: '8px auto 20px' }}>
                  Our engineering desk has logged your note ({inquiryId ? `#${inquiryId.slice(0, 8)}` : '#LOGGED'}). You can continue your project setup right away.
                </p>
                <div className="stage4-btn-stack">
                  <button
                    id="inquiry-continue-btn"
                    type="button"
                    className="btn stage4-btn-primary btn-full"
                    onClick={handleResumeToFurthestStep}
                  >
                    <span>Continue Project Setup</span>
                    <ArrowRight size={17} />
                  </button>
                  <button
                    id="inquiry-leave-btn"
                    type="button"
                    className="stage4-quiet-link"
                    onClick={handleForceClose}
                  >
                    Leave setup &amp; return
                  </button>
                </div>
              </div>
            )}

            {/* NORMAL 6-BEAT FLOW */}
            {exitView === 'none' && (
              <>
                {currentStep !== 'workspace_verifying' &&
                  currentStep !== 'final_commitment' &&
                  triggeredFeature && (
                    <div
                      key={`ctx-${currentStep}-${navDirection}`}
                      className={`context-banner ${isForward ? 'stage4-reveal-pill' : ''}`}
                    >
                      <Lock size={13} />
                      <span>
                        {isAuditTrack
                          ? 'Confidential Technical Review · Written NDA First'
                          : triggeredFeature.toLowerCase().startsWith('proceed to')
                          ? `Project File · ${projectTitle || session.referenceCode}`
                          : `Project setup: ${triggeredFeature}`}
                      </span>
                    </div>
                  )}

                <div
                  key={currentStep}
                  className={isForward ? 'anim-step-forward' : 'anim-step-back'}
                >
                {/* BEAT 1: OWNERSHIP & DELIVERY MODE (15%) */}
                {currentStep === 'ownership_setup' && (
                  <div>
                    <h1 className={`modal-h1 ${isForward ? 'stage4-reveal-question' : ''}`}>
                      {isAuditTrack
                        ? 'How should we handle this project?'
                        : 'How should we build and run this for you?'}
                    </h1>

                    <div className="choice-stack">
                      <button
                        id="ownership-managed-btn"
                        type="button"
                        className={`choice-card ${
                          ownershipMode === 'managed_business_ownership' ? 'selected' : ''
                        } ${tappedChoiceKey === 'ownership:managed_business_ownership' ? 'is-tapped' : ''} ${
                          isForward ? 'stage4-reveal-item' : ''
                        }`}
                        style={isForward ? ({ '--stagger-idx': 0 } as CSSProperties) : undefined}
                        onClick={() => handleSelectOwnership('managed_business_ownership')}
                      >
                        <div className="choice-card-top">
                          <span className="recommended-tag">Recommended</span>
                          <span className="choice-check" aria-hidden="true">
                            <Check size={14} strokeWidth={2.8} />
                          </span>
                        </div>
                        <div className="choice-row">
                          <div className="choice-icon">
                            <Building2 size={20} />
                          </div>
                          <div className="choice-text">
                            <strong className="choice-title">
                              {isAuditTrack
                                ? 'Handle & Manage Everything for Me'
                                : 'Build & Manage Everything for Me'}
                            </strong>
                            <span className="choice-desc">
                              {isAuditTrack
                                ? 'Aliax completes the engineering work and keeps it online, secure, and updated for me.'
                                : 'It belongs to me, while Aliax keeps it online, working, and updated for me.'}
                            </span>
                          </div>
                        </div>
                      </button>

                      <button
                        id="ownership-handover-btn"
                        type="button"
                        className={`choice-card ${
                          ownershipMode === 'direct_code_handover' ? 'selected' : ''
                        } ${tappedChoiceKey === 'ownership:direct_code_handover' ? 'is-tapped' : ''} ${
                          isForward ? 'stage4-reveal-item' : ''
                        }`}
                        style={isForward ? ({ '--stagger-idx': 1 } as CSSProperties) : undefined}
                        onClick={() => handleSelectOwnership('direct_code_handover')}
                      >
                        <div className="choice-card-top">
                          <span className="choice-tag-muted">I Have My Own Team</span>
                          <span className="choice-check" aria-hidden="true">
                            <Check size={14} strokeWidth={2.8} />
                          </span>
                        </div>
                        <div className="choice-row">
                          <div className="choice-icon muted">
                            <Lock size={20} />
                          </div>
                          <div className="choice-text">
                            <strong className="choice-title">
                              {isAuditTrack
                                ? 'Complete & Hand Over Code to Me'
                                : 'Send Me the Files to Run Myself'}
                            </strong>
                            <span className="choice-desc">
                              {isAuditTrack
                                ? 'Aliax completes the work and hands over all code and files to me or my developer.'
                                : 'Hand over all the code and files to me or my developer to run.'}
                            </span>
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                {/* BEAT 2A: WORKSPACE & OWNER ENTRY (35%) */}
                {currentStep === 'workspace_entry' && (
                  <div>
                    <h1 className={`modal-h1 ${isForward ? 'stage4-reveal-question' : ''}`}>
                      {isAuditTrack
                        ? 'Who should this confidential file be registered under?'
                        : 'Who should this project file be registered under?'}
                    </h1>

                    <div
                      className={`field-group ${isForward ? 'stage4-reveal-item' : ''}`}
                      style={isForward ? ({ '--stagger-idx': 0 } as CSSProperties) : undefined}
                    >
                      <label className="field-label" htmlFor="workspace-title-input">
                        {isAuditTrack
                          ? 'Project Reference Name (a code name is fine if confidential)'
                          : 'Project or App Name'}
                      </label>
                      <input
                        id="workspace-title-input"
                        type="text"
                        className="modal-input"
                        placeholder={
                          isAuditTrack
                            ? 'e.g. Project Alpha or your app/site name'
                            : 'e.g. Wrightsville Schools Portal'
                        }
                        value={projectTitle}
                        onChange={(e) => setProjectTitle(e.target.value)}
                      />
                    </div>

                    <div
                      className={`field-group ${isForward ? 'stage4-reveal-item' : ''}`}
                      style={isForward ? ({ '--stagger-idx': 1 } as CSSProperties) : undefined}
                    >
                      <label className="field-label" htmlFor="workspace-owner-input">
                        Your Full Name
                      </label>
                      <input
                        id="workspace-owner-input"
                        type="text"
                        className="modal-input"
                        placeholder="e.g. Adebayo Okafor"
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                      />
                    </div>

                    <div
                      className={isForward ? 'stage4-reveal-item' : ''}
                      style={
                        isForward
                          ? ({ marginTop: 22, '--stagger-idx': 2 } as CSSProperties)
                          : { marginTop: 22 }
                      }
                    >
                      <button
                        id="verify-workspace-btn"
                        type="button"
                        className="btn stage4-btn-primary btn-full"
                        disabled={projectTitle.trim().length < 2 || ownerName.trim().length < 2}
                        onClick={handleStartWorkspaceScan}
                      >
                        <span>Verify &amp; Reserve Project File</span>
                        <ArrowRight size={17} />
                      </button>
                    </div>
                  </div>
                )}

                {/* BEAT 2B: ~3.2s WORKSPACE PROVISIONING SCAN (35%) */}
                {currentStep === 'workspace_verifying' && (
                  <div className="verify-scan-box">
                    <div className="verify-mark-wrap">
                      <EngineeringMotionMark size={52} />
                    </div>
                    <h2 className="verify-title">Preparing Your Project File...</h2>
                    <p className="modal-sub" style={{ marginTop: 4 }}>
                      Reserving ownership record for {projectTitle}
                    </p>

                    <div className="scan-stages">
                      <div className="scan-stage-row active">
                        <CheckCircle2 size={16} />
                        <span>Allocating reference #{session.referenceCode}</span>
                      </div>
                      <div
                        className={`scan-stage-row ${verificationStage >= 2 ? 'active' : 'pending'}`}
                      >
                        {verificationStage >= 2 ? (
                          <CheckCircle2 size={16} />
                        ) : (
                          <Loader2 size={16} className="anim-spin" />
                        )}
                        <span>
                          {isAuditTrack
                            ? 'Preparing written confidentiality record (NDA)'
                            : `Binding blueprint modules (${projectTitle})`}
                        </span>
                      </div>
                      <div
                        className={`scan-stage-row ${verificationStage >= 3 ? 'active' : 'pending'}`}
                      >
                        {verificationStage >= 3 ? (
                          <CheckCircle2 size={16} />
                        ) : (
                          <Loader2 size={16} className="anim-spin" />
                        )}
                        <span>Preparing ownership record for {ownerName}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* BEAT 2C: OFFICIAL ALIAX PROJECT FILE CARD (35%) */}
                {currentStep === 'workspace_confirm' && (
                  <div>
                    <h1 className={`modal-h1 ${isForward ? 'stage4-reveal-question' : ''}`}>
                      Project File Ready
                    </h1>
                    <p
                      className={`modal-sub ${isForward ? 'stage4-reveal-item' : ''}`}
                      style={isForward ? ({ '--stagger-idx': 0 } as CSSProperties) : undefined}
                    >
                      Confirm your registration details below before we lock your delivery channel.
                    </p>

                    <div
                      className={`trophy-card ${isForward ? 'stage4-reveal-item' : ''}`}
                      style={isForward ? ({ '--stagger-idx': 1 } as CSSProperties) : undefined}
                    >
                      <div className="trophy-banner">
                        <div className="trophy-banner-emblem">
                          <FileCheck2 size={18} />
                        </div>
                        <div className="trophy-banner-text">
                          <span className="trophy-kicker">PROJECT FILE RESERVED · VERIFIED</span>
                          <strong className="trophy-heading">{projectTitle}</strong>
                        </div>
                      </div>

                      <div className="trophy-rows">
                        <div className="trophy-row">
                          <span className="trophy-row-label">Owner</span>
                          <span className="trophy-row-value">{ownerName}</span>
                        </div>
                        <div className="trophy-row">
                          <span className="trophy-row-label">Project Title</span>
                          <span className="trophy-row-value">{projectTitle}</span>
                        </div>
                        <div className="trophy-row">
                          <span className="trophy-row-label">Setup Type</span>
                          <span className="trophy-row-value">
                            {ownershipMode === 'direct_code_handover'
                              ? isAuditTrack
                                ? 'Complete & Hand Over Code to Me'
                                : 'Send Me the Files to Run Myself'
                              : isAuditTrack
                              ? 'Handle & Manage Everything for Me'
                              : 'Build & Manage Everything for Me'}
                          </span>
                        </div>
                        <div className="trophy-row">
                          <span className="trophy-row-label">Reference</span>
                          <span className="trophy-row-value mono">#{session.referenceCode}</span>
                        </div>
                        {hasEarlyContact && (
                          <div className="trophy-row">
                            <span className="trophy-row-label">Delivery Line</span>
                            <span className="trophy-row-value mono">
                              {notifMethod === 'email'
                                ? notifContact
                                : formatPhoneDisplay(notifContact, visitorCountry)}
                              <button
                                type="button"
                                className="stage4-inline-edit-link"
                                onClick={() => {
                                  setEditingContactFromConfirm(true);
                                  setNavDirection('forward');
                                  currentStepRef.current = 'notif_input';
                                  setCurrentStep('notif_input');
                                  onStepChange?.('notif_input', maxVisitedStepRef.current);
                                }}
                              >
                                Change
                              </button>
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div
                      className={`stage4-btn-stack ${isForward ? 'stage4-reveal-item' : ''}`}
                      style={
                        isForward
                          ? ({ marginTop: 20, '--stagger-idx': 2 } as CSSProperties)
                          : { marginTop: 20 }
                      }
                    >
                      <button
                        id="confirm-workspace-btn"
                        type="button"
                        className="btn stage4-btn-primary btn-full"
                        onClick={() => {
                          triggerHaptic('heavy');
                          logFunnelTelemetry(
                            session.id,
                            'confirmed_project_file',
                            'funnel',
                            'workspace_confirm'
                          );
                          if (hasEarlyContact) {
                            setEditingContactFromConfirm(false);
                            syncFunnelInBackground(session.id, {
                              funnelStep: 'launch_timeline',
                              maxVisitedStep: 'launch_timeline',
                            });
                            advanceToStep('launch_timeline');
                            return;
                          }
                          syncFunnelInBackground(session.id, {
                            funnelStep: 'notif_select',
                            maxVisitedStep: 'notif_select',
                          });
                          advanceToStep('notif_select');
                        }}
                      >
                        <span>
                          {isAuditTrack ? 'Confirm File Details' : 'Confirm Ownership Details'}
                        </span>
                        <ArrowRight size={17} />
                      </button>
                      <button
                        id="edit-workspace-btn"
                        type="button"
                        className="stage4-quiet-link"
                        onClick={() => {
                          logFunnelTelemetry(
                            session.id,
                            'edited_project_file',
                            'funnel',
                            'workspace_confirm'
                          );
                          setNavDirection('back');
                          currentStepRef.current = 'workspace_entry';
                          setCurrentStep('workspace_entry');
                          onStepChange?.('workspace_entry', maxVisitedStepRef.current);
                        }}
                      >
                        Edit details
                      </button>
                    </div>
                  </div>
                )}

                {/* BEAT 3A: DELIVERY CHANNEL SELECTION (55%) */}
                {currentStep === 'notif_select' && (
                  <div>
                    <h1 className={`modal-h1 ${isForward ? 'stage4-reveal-question' : ''}`}>
                      {isAuditTrack
                        ? 'Where should we send your written confidentiality agreement & updates?'
                        : 'Where should your Senior Engineer send your sample preview link?'}
                    </h1>

                    <div className="choice-stack">
                      <button
                        id="notif-whatsapp-btn"
                        type="button"
                        className={`choice-card ${
                          tappedChoiceKey === 'notif:whatsapp' ? 'is-tapped' : ''
                        } ${isForward ? 'stage4-reveal-item' : ''}`}
                        style={isForward ? ({ '--stagger-idx': 0 } as CSSProperties) : undefined}
                        onClick={() => handleSelectNotifMethod('whatsapp')}
                      >
                        <div className="choice-card-top">
                          <span className="recommended-tag">Recommended</span>
                        </div>
                        <div className="choice-row">
                          <div className="choice-icon">
                            <MessageSquare size={20} />
                          </div>
                          <div className="choice-text">
                            <strong className="choice-title">WhatsApp</strong>
                            <span className="choice-desc">
                              {isAuditTrack
                                ? 'Written confidentiality agreement (NDA) and direct contact from your Senior Engineer.'
                                : 'Direct sample preview link and quick updates from your Senior Engineer.'}
                            </span>
                          </div>
                        </div>
                      </button>

                      <button
                        id="notif-sms-btn"
                        type="button"
                        className={`choice-card ${
                          tappedChoiceKey === 'notif:sms' ? 'is-tapped' : ''
                        } ${isForward ? 'stage4-reveal-item' : ''}`}
                        style={isForward ? ({ '--stagger-idx': 1 } as CSSProperties) : undefined}
                        onClick={() => handleSelectNotifMethod('sms')}
                      >
                        <div className="choice-row">
                          <div className="choice-icon muted">
                            <Smartphone size={20} />
                          </div>
                          <div className="choice-text">
                            <strong className="choice-title">SMS Text</strong>
                            <span className="choice-desc">
                              {isAuditTrack
                                ? 'Quick text alert when your Senior Engineer is ready to review.'
                                : 'Standard text alert when your working link is ready.'}
                            </span>
                          </div>
                        </div>
                      </button>

                      <button
                        id="notif-email-btn"
                        type="button"
                        className={`choice-card ${
                          tappedChoiceKey === 'notif:email' ? 'is-tapped' : ''
                        } ${isForward ? 'stage4-reveal-item' : ''}`}
                        style={isForward ? ({ '--stagger-idx': 2 } as CSSProperties) : undefined}
                        onClick={() => handleSelectNotifMethod('email')}
                      >
                        <div className="choice-row">
                          <div className="choice-icon muted">
                            <Mail size={20} />
                          </div>
                          <div className="choice-text">
                            <strong className="choice-title">Email Address</strong>
                            <span className="choice-desc">
                              {isAuditTrack
                                ? 'Written confidentiality agreement (NDA) and technical plan sent to your inbox.'
                                : 'Official build link and written agreement sent to your inbox.'}
                            </span>
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                {/* BEAT 3B: GEO-AWARE CONTACT INPUT (55%) */}
                {currentStep === 'notif_input' && (
                  <div>
                    <h1 className={`modal-h1 ${isForward ? 'stage4-reveal-question' : ''}`}>
                      Enter your{' '}
                      {notifMethod === 'email'
                        ? 'email address'
                        : notifMethod === 'whatsapp'
                        ? 'WhatsApp number'
                        : 'SMS phone number'}
                    </h1>

                    <div
                      className={`field-group ${isForward ? 'stage4-reveal-item' : ''}`}
                      style={isForward ? ({ '--stagger-idx': 0 } as CSSProperties) : undefined}
                    >
                      <label className="field-label" htmlFor="notif-contact-input">
                        {notifMethod === 'email'
                          ? 'Email Address'
                          : isNgMarket && !notifContact.trim().startsWith('+')
                          ? 'Phone Number (+234 or international +)'
                          : `Phone Number (${defaultDialCode} or E.164)`}
                      </label>

                      {notifMethod === 'email' ? (
                        <input
                          id="notif-contact-input"
                          type="email"
                          className="modal-input"
                          placeholder="name@company.com"
                          value={notifContact}
                          onChange={(e) => setNotifContact(e.target.value)}
                        />
                      ) : isNgMarket && !notifContact.trim().startsWith('+') ? (
                        <div className="phone-input-wrap">
                          <span className="phone-prefix">+234</span>
                          <input
                            id="notif-contact-input"
                            type="tel"
                            inputMode="tel"
                            className="phone-input"
                            placeholder="0803 860 1217"
                            value={notifContact}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw.trim().startsWith('+')) {
                                setNotifContact(raw);
                                return;
                              }
                              const val = sanitizeNigerianPhoneInput(raw);
                              setNotifContact(val);
                              if (isNigerianPhoneComplete(val)) {
                                triggerHaptic('accountFilled');
                              }
                            }}
                          />
                        </div>
                      ) : (
                        <input
                          id="notif-contact-input"
                          type="tel"
                          inputMode="tel"
                          className="modal-input mono"
                          placeholder={`${defaultDialCode} 7911 123456`}
                          value={notifContact}
                          onChange={(e) => setNotifContact(e.target.value)}
                        />
                      )}
                      {notifMethod !== 'email' && (
                        <p className="stage4-phone-privacy-note">
                          <Lock size={11} strokeWidth={2.4} />
                          <span>Private &mdash; only your Senior Engineer uses this line</span>
                        </p>
                      )}
                    </div>

                    <div
                      className={isForward ? 'stage4-reveal-item' : ''}
                      style={
                        isForward
                          ? ({ marginTop: 22, '--stagger-idx': 1 } as CSSProperties)
                          : { marginTop: 22 }
                      }
                    >
                      <button
                        id="submit-notif-btn"
                        type="button"
                        className="btn stage4-btn-primary btn-full"
                        disabled={!contactStepValid}
                        onClick={handleSubmitNotifContact}
                      >
                        <span>Continue</span>
                        <ArrowRight size={17} />
                      </button>
                    </div>
                  </div>
                )}

                {/* BEAT 3C: INSTANT CONTACT CONFIRMATION (55%, NO DELAY) */}
                {currentStep === 'notif_confirm' && (
                  <div>
                    <h1 className={`modal-h1 ${isForward ? 'stage4-reveal-question' : ''}`}>
                      Confirm your contact line
                    </h1>
                    <p
                      className={`modal-sub ${isForward ? 'stage4-reveal-item' : ''}`}
                      style={isForward ? ({ '--stagger-idx': 0 } as CSSProperties) : undefined}
                    >
                      Make sure this is accurate so your Senior Expert can reach you without delay.
                    </p>

                    <div
                      className={`stage4-confirm-box ${isForward ? 'stage4-reveal-item' : ''}`}
                      style={isForward ? ({ '--stagger-idx': 1 } as CSSProperties) : undefined}
                    >
                      <span className="field-label">
                        {notifMethod === 'email'
                          ? 'Delivery Email'
                          : notifMethod === 'whatsapp'
                          ? 'WhatsApp Number'
                          : 'SMS Number'}
                      </span>
                      <p className="stage4-confirm-value mono">
                        {notifMethod === 'email'
                          ? notifContact
                          : formatPhoneDisplay(notifContact, visitorCountry)}
                      </p>
                    </div>

                    <div
                      className={`stage4-btn-stack ${isForward ? 'stage4-reveal-item' : ''}`}
                      style={
                        isForward
                          ? ({ marginTop: 20, '--stagger-idx': 2 } as CSSProperties)
                          : { marginTop: 20 }
                      }
                    >
                      <button
                        id="confirm-notif-btn"
                        type="button"
                        className="btn stage4-btn-primary btn-full"
                        onClick={handleConfirmNotifContact}
                      >
                        <span>Confirm &amp; Continue</span>
                        <ArrowRight size={17} />
                      </button>
                      <button
                        id="edit-notif-btn"
                        type="button"
                        className="stage4-quiet-link"
                        onClick={() => {
                          logFunnelTelemetry(
                            session.id,
                            'edited_contact_line',
                            'funnel',
                            'notif_confirm',
                            { channel: notifMethod }
                          );
                          setNavDirection('back');
                          currentStepRef.current = 'notif_input';
                          setCurrentStep('notif_input');
                          onStepChange?.('notif_input', maxVisitedStepRef.current);
                        }}
                      >
                        Edit line
                      </button>
                    </div>
                  </div>
                )}

                {/* BEAT 4: LAUNCH TIMELINE (70%, 1-TAP) */}
                {currentStep === 'launch_timeline' && (
                  <div>
                    <h1 className={`modal-h1 ${isForward ? 'stage4-reveal-question' : ''}`}>
                      {isAuditTrack
                        ? 'How soon do you want engineering work to start?'
                        : 'When would you like to launch this?'}
                    </h1>

                    <div className="choice-stack">
                      {(isAuditTrack
                        ? (['As soon as possible', 'Within 1 to 2 months', 'No fixed rush'] as const)
                        : LAUNCH_TIMELINE_OPTIONS
                      ).map((option, idx) => (
                        <button
                          key={option}
                          id={`timeline-option-${idx}`}
                          type="button"
                          className={`choice-card choice-card-compact ${
                            launchTimeline === option ? 'selected' : ''
                          } ${tappedChoiceKey === `timeline:${option}` ? 'is-tapped' : ''} ${
                            isForward ? 'stage4-reveal-item' : ''
                          }`}
                          style={isForward ? ({ '--stagger-idx': idx } as CSSProperties) : undefined}
                          onClick={() => handleSelectTimeline(option)}
                        >
                          <div className="choice-row choice-row-between">
                            <div className="choice-row">
                              <div className="choice-icon muted">
                                <Clock size={19} />
                              </div>
                              <strong className="choice-title">{option}</strong>
                            </div>
                            <ArrowRight size={17} className="choice-arrow" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* BEAT 5: PROJECT BUDGET RANGE (85%, 1-TAP, EXACT LOCKED SPEC) */}
                {currentStep === 'budget_select' && (
                  <div>
                    <h1 className={`modal-h1 ${isForward ? 'stage4-reveal-question' : ''}`}>
                      {isAuditTrack
                        ? 'What is your estimated budget for this work?'
                        : 'What budget do you have in mind for this project?'}
                    </h1>
                    <p
                      className={`stage4-expert-sub ${isForward ? 'stage4-reveal-item' : ''}`}
                      style={isForward ? ({ '--stagger-idx': 0 } as CSSProperties) : undefined}
                    >
                      <ShieldCheck size={15} />
                      <span>
                        {isAuditTrack
                          ? 'A Senior Engineer will review this — fixed cost confirmed after technical review.'
                          : 'A Senior Expert will review this.'}
                      </span>
                    </p>

                    <div className="choice-stack">
                      {pricing.budgetOptions.map((option, idx) => (
                        <button
                          key={option}
                          id={`budget-option-${idx}`}
                          type="button"
                          className={`choice-card choice-card-compact budget-card budget-tier-${idx} ${
                            budgetRange === option ? 'selected' : ''
                          } ${tappedChoiceKey === `budget:${option}` ? 'is-tapped' : ''} ${
                            isForward ? 'stage4-reveal-item' : ''
                          }`}
                          style={
                            isForward
                              ? ({ '--stagger-idx': idx + 1 } as CSSProperties)
                              : undefined
                          }
                          onClick={() => handleSelectBudget(option)}
                        >
                          <div className="choice-row choice-row-between">
                            <strong className="budget-range-label">{option}</strong>
                            <span className="budget-arrow-pill" aria-hidden="true">
                              <ArrowRight size={15} strokeWidth={2.5} />
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* BEAT 6: FINAL COMMITMENT (100% — ZERO-SCROLL MOBILE LAYOUT) */}
                {currentStep === 'final_commitment' && (
                  <div className="stage4-final-wrap">
                    <h1
                      className={`modal-h1 stage4-final-h1 ${
                        isForward ? 'stage4-reveal-question' : ''
                      }`}
                    >
                      Review &amp; start your project
                    </h1>

                    {/* Entirely Tappable Voice Note Card */}
                    {config.audioEnabled && (
                      <div
                        id="audio-card-tap-target"
                        role="button"
                        tabIndex={0}
                        className={`audio-card audio-card-tappable ${
                          audioHighlight ? 'highlight' : ''
                        } ${isPlayingAudio ? 'playing' : ''} ${
                          isForward ? 'stage4-reveal-item' : ''
                        }`}
                        style={isForward ? ({ '--stagger-idx': 0 } as CSSProperties) : undefined}
                        onClick={handleToggleAudio}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleToggleAudio();
                          }
                        }}
                        aria-label={
                          isPlayingAudio
                            ? 'Pause voice note'
                            : 'Tap here to play voice note'
                        }
                      >
                        <button
                          id="toggle-explainer-audio-btn"
                          type="button"
                          className="audio-play-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleAudio();
                          }}
                          aria-label={isPlayingAudio ? 'Pause voice note' : 'Play voice note'}
                        >
                          {isPlayingAudio ? <Pause size={18} /> : <Play size={18} />}
                        </button>

                        <div className="audio-meta-col">
                          <div className="audio-label-row">
                            <Volume2 size={14} className="audio-vol-icon" />
                            <span>
                              {isPlayingAudio
                                ? 'Playing voice note...'
                                : audioQualified
                                ? 'Voice note heard'
                                : 'Tap here to listen'}
                            </span>
                            {audioQualified && (
                              <span className="audio-done-pill">
                                <Check size={11} strokeWidth={3} />
                                <span>Heard</span>
                              </span>
                            )}
                          </div>

                          <div
                            className="audio-track-wrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div
                              className="audio-track-fill"
                              style={{ width: `${audioProgressPct}%` }}
                            />
                            <input
                              id="explainer-audio-slider"
                              type="range"
                              className="audio-range"
                              min={0}
                              max={audioDuration || 65}
                              step={0.1}
                              value={Math.min(audioCurrentTime, audioDuration || 65)}
                              onClick={(e) => e.stopPropagation()}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                setIsScrubbing(true);
                              }}
                              onPointerUp={(e) => {
                                e.stopPropagation();
                                setIsScrubbing(false);
                                const val = parseFloat((e.target as HTMLInputElement).value);
                                safelyApplyTime(val);
                                logFunnelTelemetry(
                                  session.id,
                                  'audio_scrubbed',
                                  'engagement',
                                  'final_commitment',
                                  {
                                    toSec: Math.round(val),
                                    pct:
                                      audioDuration > 0
                                        ? Math.round((val / audioDuration) * 100)
                                        : 0,
                                  }
                                );
                                if (
                                  !audioQualifiedRef.current &&
                                  audioDuration > 0 &&
                                  val / audioDuration >= 0.98
                                ) {
                                  audioQualifiedRef.current = true;
                                  setAudioQualified(true);
                                  setAudioNudgeText('');
                                  void patchFunnelState(session.id, { audioQualified: true }).catch(() => {});
                                }
                              }}
                              onChange={(e) => {
                                e.stopPropagation();
                                const val = parseFloat(e.target.value);
                                setIsScrubbing(true);
                                setAudioCurrentTime(val);
                                safelyApplyTime(val);
                              }}
                              aria-label="Audio progress"
                            />
                          </div>

                          <div className="audio-time-row mono">
                            <span>{formatTime(audioCurrentTime)}</span>
                            <span>{formatTime(audioDuration)}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {audioNudgeText && !audioQualified && config.audioEnabled && (
                      <p className="audio-nudge-msg">{audioNudgeText}</p>
                    )}

                    {/* Sealed Green-Outlined Project File Dossier Card */}
                    <div
                      className={`receipt-summary-card receipt-summary-card-featured ${
                        isForward ? 'stage4-reveal-item' : ''
                      }`}
                      style={
                        isForward
                          ? ({ '--stagger-idx': config.audioEnabled ? 1 : 0 } as CSSProperties)
                          : undefined
                      }
                    >
                      <div className="receipt-card-header">
                        <Lock size={13} />
                        <span className="receipt-card-header-title">
                          Project File · {projectTitle || session.referenceCode}
                        </span>
                      </div>

                      <div className="receipt-rows-block">
                        <div className="receipt-row">
                          <span>Owner</span>
                          <strong>{ownerName || projectTitle}</strong>
                        </div>
                        <div className="receipt-row">
                          <span>Project</span>
                          <strong>{projectTitle}</strong>
                        </div>
                        <div className="receipt-row">
                          <span>Delivery Line</span>
                          <strong className="mono">
                            {notifMethod === 'email'
                              ? notifContact
                              : maskPhoneDisplay(notifContact, visitorCountry)}
                          </strong>
                        </div>
                        {launchTimeline && (
                          <div className="receipt-row">
                            <span>{isAuditTrack ? 'Start Timeline' : 'Launch Timeline'}</span>
                            <strong>{launchTimeline}</strong>
                          </div>
                        )}
                        {budgetRange && (
                          <div className="receipt-row">
                            <span>Project Budget</span>
                            <strong>{budgetRange}</strong>
                          </div>
                        )}
                      </div>

                      <div className="receipt-assurances-box">
                        <ul className="anchor-guarantees anchor-guarantees-compact">
                          {isAuditTrack ? (
                            <>
                              <li>
                                <CheckCircle2 size={14} />
                                <span>
                                  <strong>Written confidentiality agreement (NDA)</strong> sent before private details
                                </span>
                              </li>
                              <li>
                                <CheckCircle2 size={14} />
                                <span>
                                  <strong>Direct Senior Engineer</strong> technical review &amp; written plan
                                </span>
                              </li>
                              <li>
                                <CheckCircle2 size={14} />
                                <span>
                                  <strong>Fixed timeline &amp; cost</strong> before full work · {config.cacNumber}
                                </span>
                              </li>
                            </>
                          ) : (
                            <>
                              <li>
                                <CheckCircle2 size={14} />
                                <span>
                                  <strong>Senior Engineer</strong> reviews your project details
                                </span>
                              </li>
                              <li>
                                <CheckCircle2 size={14} />
                                <span>
                                  <strong>Sample preview</strong> via WhatsApp &amp; Email
                                </span>
                              </li>
                              <li>
                                <CheckCircle2 size={14} />
                                <span>
                                  <strong>Signed 1-page agreement</strong> · {config.cacNumber}
                                </span>
                              </li>
                            </>
                          )}
                        </ul>
                      </div>
                    </div>

                    {/* Primary CTA Gate (Zero Price Mentioned on Button) */}
                    <div
                      className={`stage4-final-cta-wrap ${isForward ? 'stage4-reveal-item' : ''}`}
                      style={
                        isForward
                          ? ({ '--stagger-idx': config.audioEnabled ? 2 : 1 } as CSSProperties)
                          : undefined
                      }
                    >
                      {!config.audioEnabled || audioQualified ? (
                        <button
                          id="final-pay-cta-btn"
                          type="button"
                          className="btn stage4-btn-primary btn-full stage4-pay-cta"
                          disabled={paymentBusy}
                          onClick={handleStartPayment}
                        >
                          {paymentBusy ? (
                            <>
                              <Loader2 size={18} className="anim-spin" />
                              <span>Opening Secure Setup...</span>
                            </>
                          ) : (
                            <>
                              <span>Proceed to Project Setup</span>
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
                          <Volume2 size={16} />
                          <span>
                            {isPlayingAudio
                              ? 'Playing voice note...'
                              : 'Listen to voice note above'}
                          </span>
                        </button>
                      )}
                    </div>

                    {(!config.audioEnabled || audioQualified || showTransferSheet) && (
                      <div
                        className={`stage4-post-cta-links ${isForward ? 'stage4-reveal-item' : ''}`}
                        style={
                          isForward
                            ? ({ '--stagger-idx': config.audioEnabled ? 3 : 2 } as CSSProperties)
                            : undefined
                        }
                      >
                        <button
                          id="toggle-transfer-sheet-btn"
                          type="button"
                          className="stage4-transfer-toggle"
                          onClick={() => {
                            triggerHaptic('medium');
                            setShowTransferSheet((prev) => {
                              const next = !prev;
                              logFunnelTelemetry(
                                session.id,
                                'toggled_bank_transfer_sheet',
                                'payment',
                                'final_commitment',
                                { open: next }
                              );
                              return next;
                            });
                          }}
                        >
                          {showTransferSheet
                            ? 'Hide Direct Bank Transfer'
                            : 'Prefer Direct Bank Transfer or Receipt Upload?'}
                        </button>
                      </div>
                    )}

                    {showPostKorapayStrip && !showTransferSheet && (
                      <div
                        className="anim-fade-in"
                        style={{
                          marginTop: 10,
                          padding: '10px 12px',
                          borderRadius: 12,
                          background: '#f3fbf7',
                          border: '1px solid #cce7d8',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          fontSize: 12.5,
                          color: '#064e3b',
                        }}
                      >
                        <span>Prefer bank transfer or have a question?</span>
                        <div style={{ display: 'flex', gap: 10, flexShrink: 0 }}>
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic('medium');
                              setShowTransferSheet(true);
                              logFunnelTelemetry(
                                session.id,
                                'toggled_bank_transfer_sheet',
                                'payment',
                                'final_commitment',
                                { open: true, source: 'post_korapay_strip' }
                              );
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              color: '#047857',
                              fontWeight: 700,
                              cursor: 'pointer',
                              textDecoration: 'underline',
                              fontSize: 12.5,
                            }}
                          >
                            Bank transfer
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic('light');
                              exitViewRef.current = 'need_help';
                              setExitView('need_help');
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              color: '#0f172a',
                              fontWeight: 600,
                              cursor: 'pointer',
                              textDecoration: 'underline',
                              fontSize: 12.5,
                            }}
                          >
                            Ask a question
                          </button>
                        </div>
                      </div>
                    )}

                    {paymentStatusNote && (
                      <p className="stage4-status-note">{paymentStatusNote}</p>
                    )}

                    {/* Direct Bank Transfer & Receipt Upload Sheet (Fintech Rebuild) */}
                    {showTransferSheet && (
                      <div ref={transferSheetRef} className="transfer-sheet anim-fade-in">
                        <div className="transfer-sheet-head">
                          <div className="transfer-head-left">
                            <span className="transfer-kicker">DIRECT BANK TRANSFER</span>
                            <strong className="transfer-amount">
                              {formatMoney(activePayAmount, activePayCurrency)}
                            </strong>
                          </div>
                          <span className="mono transfer-ref">
                            {activePayReference || `#${session.referenceCode}`}
                          </span>
                        </div>

                        <div className="transfer-account-hero">
                          <div className="transfer-account-top">
                            <div className="transfer-account-num-col">
                              <span className="transfer-account-label">Account Number</span>
                              <strong className="mono transfer-account-number">
                                {config.fallbackAccountNumber}
                              </strong>
                            </div>
                            <button
                              id="copy-fallback-account-btn"
                              type="button"
                              className={`transfer-copy-btn ${copiedAccount ? 'is-copied' : ''}`}
                              onClick={() => {
                                triggerHaptic('medium');
                                void navigator.clipboard?.writeText(config.fallbackAccountNumber);
                                logFunnelTelemetry(
                                  session.id,
                                  'copied_bank_account',
                                  'payment',
                                  'final_commitment'
                                );
                                setCopiedAccount(true);
                                setTimeout(() => setCopiedAccount(false), 1800);
                              }}
                            >
                              {copiedAccount ? <Check size={14} strokeWidth={2.8} /> : <Copy size={14} />}
                              <span>{copiedAccount ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>

                          <div className="transfer-bank-meta">
                            <div className="transfer-bank-row">
                              <span>Bank</span>
                              <strong>{config.fallbackBankName}</strong>
                            </div>
                            <div className="transfer-bank-row">
                              <span>Account Name</span>
                              <strong>{config.fallbackAccountName}</strong>
                            </div>
                          </div>
                        </div>

                        <form onSubmit={handleUploadProof} className="transfer-upload-form">
                          <label
                            htmlFor="upload-receipt-input"
                            className={`transfer-dropzone ${proofFile ? 'has-file' : ''}`}
                          >
                            <input
                              id="upload-receipt-input"
                              type="file"
                              accept="image/png,image/jpeg,image/webp,application/pdf"
                              onChange={(e) => {
                                const file = e.target.files?.[0] || null;
                                if (file) triggerHaptic('medium');
                                setProofFile(file);
                              }}
                              className="sr-only"
                            />
                            <div className="transfer-dropzone-icon">
                              {proofFile ? (
                                <CheckCircle2 size={20} strokeWidth={2.4} />
                              ) : (
                                <Upload size={20} strokeWidth={2.2} />
                              )}
                            </div>
                            <div className="transfer-dropzone-copy">
                              <strong className="transfer-dropzone-title">
                                {proofFile ? proofFile.name : 'Tap to upload payment receipt'}
                              </strong>
                              <span className="transfer-dropzone-sub">
                                {proofFile ? 'Receipt ready · Tap to change file' : 'PNG, JPG, or PDF'}
                              </span>
                            </div>
                          </label>

                          <button
                            id="submit-receipt-btn"
                            type="submit"
                            className="btn stage4-btn-primary btn-full transfer-submit-btn"
                            disabled={!proofFile || uploadingProof}
                          >
                            {uploadingProof ? (
                              <>
                                <Loader2 size={16} className="anim-spin" />
                                <span>Confirming Receipt...</span>
                              </>
                            ) : (
                              <>
                                <Upload size={16} />
                                <span>Submit Transfer Proof</span>
                              </>
                            )}
                          </button>
                        </form>

                        {hasLiveKorapayKey && activePayReference && (
                          <button
                            id="reverify-korapay-btn"
                            type="button"
                            className="btn stage4-btn-secondary btn-full transfer-reverify-btn"
                            disabled={paymentBusy}
                            onClick={handleReverifyKorapayPayment}
                          >
                            <RefreshCw size={15} />
                            <span>I Already Paid · Re-Verify Transfer</span>
                          </button>
                        )}

                        {!hasLiveKorapayKey && isLocalHost && (
                          <button
                            id="sandbox-confirm-pay-btn"
                            type="button"
                            className="btn stage4-btn-secondary btn-full"
                            style={{ fontSize: 12, minHeight: 40 }}
                            disabled={paymentBusy}
                            onClick={handleSandboxDevConfirm}
                          >
                            [Local Dev] Simulate Instant {pricing.formattedCommitment} Success
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
                </div>
              </>
            )}
          </div>
        </div>
      </main>

      <footer className="modal-footer-security">
        <Lock size={12} />
        <span>
          {config.companyName} · CAC {config.cacNumber} · Private &amp; Encrypted
        </span>
      </footer>
    </div>,
    document.body
  );
}
