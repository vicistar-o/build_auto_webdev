import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type {
  CommitmentStep,
  ExitView,
  GuidedBriefDraft,
  ProjectSessionDTO,
  ProjectType,
  PublicPlatformConfig,
  SavedPaidProject,
  SavedStep4Progress,
  ScopingMessageDTO,
} from '../types';

const DEFAULT_BRIEF_DRAFT: GuidedBriefDraft = {
  step: 1,
  intent: '',
  ideaText: '',
  paymentOrGoal: '',
  brandName: '',
  scopingTrack: 'new_build',
  isExistingProject: false,
};
import {
  clearLocalFunnelState,
  clearStep4Progress,
  createScopingSession,
  fetchPublicConfig,
  fetchSession,
  generateFrontPreviewRequest,
  isSessionNotFoundError,
  logFunnelTelemetry,
  readActiveModalSnapshot,
  readCurrentSessionId,
  readLocalFunnelState,
  readPaidProjects,
  readStep4Progress,
  saveCurrentSessionId,
  savePaidProject,
  sendScopingMessage,
  submitStructuredBrief,
  writeActiveModalSnapshot,
  writeLocalFunnelState,
} from '../lib/api';
import { pickHighestCommitmentStep, resolvePeakCommitmentStep, shouldResumeCommitmentModal } from '../lib/flowHistoryLadder';
import { preloadGeoAudio } from '../lib/geoAudio';
import {
  flushTelemetryQueue,
  getVisitorId,
  initGlobalTelemetryLifecycle,
  recordTelemetryEvent,
  setTelemetrySessionId,
} from '../lib/telemetry';
import {
  trackMetaCompleteRegistration,
  trackMetaViewContent,
} from '../lib/metaPixel';
import { getLocalizedStage4Pricing } from '../lib/stage4Pricing';
import { PresetEntryStage } from '../components/PresetEntryStage';
import { ScopingArchitectChat, type StructuredBriefPayload } from '../components/ScopingArchitectChat';
import { BuildTheatreAndPreview } from '../components/BuildTheatreAndPreview';
import { ProjectCommitmentModal } from '../components/ProjectCommitmentModal';

const DEFAULT_CONFIG: PublicPlatformConfig = {
  commitmentFee: 5000,
  standardAnchorFee: 25000,
  textGateEnabled: false,
  audioEnabled: true,
  simulatedFailureEnabled: false,
  audioUrl: '/audio/final-cta-ng.mp3',
  adminWhatsapp: '2347081912104',
  leadEngineerName: 'Victor Ogazie',
  companyName: 'Aliax Services',
  cacNumber: 'BN 9763151',
  korapayPublicKey: '',
  hasLiveKorapayKey: false,
  fallbackBankName: 'Access Bank',
  fallbackAccountNumber: '1483504360',
  fallbackAccountName: 'Victor Chiemerie Ogazie (Aliax Services)',
};

type Stage = 'entry' | 'scoping' | 'building_preview' | 'preview_ready';

interface InitialFunnelBoot {
  isReset: boolean;
  hydratedFromLocal: boolean;
  paidProjects: SavedPaidProject[];
  savedStep4: SavedStep4Progress | null;
  stage: Stage;
  session: ProjectSessionDTO | null;
  messages: ScopingMessageDTO[];
  modalOpen: boolean;
  modalInitialStep: CommitmentStep;
  modalMaxStep: CommitmentStep | null;
  briefDraft: GuidedBriefDraft;
  triggeredFeature: string;
  animateBlueprintWiring: boolean;
}

function computeInitialFunnelBoot(): InitialFunnelBoot {
  const defaultBoot: InitialFunnelBoot = {
    isReset: false,
    hydratedFromLocal: false,
    paidProjects: [],
    savedStep4: null,
    stage: 'entry',
    session: null,
    messages: [],
    modalOpen: false,
    modalInitialStep: 'ownership_setup',
    modalMaxStep: null,
    briefDraft: { ...DEFAULT_BRIEF_DRAFT },
    triggeredFeature: 'Main Working System',
    animateBlueprintWiring: true,
  };

  if (typeof window === 'undefined') {
    return defaultBoot;
  }

  const params = new URLSearchParams(window.location.search);
  if (params.get('new') === '1' || params.get('reset') === '1') {
    saveCurrentSessionId(null);
    clearStep4Progress();
    writeActiveModalSnapshot(null);
    clearLocalFunnelState();
    window.history.replaceState(null, '', '/');
    return {
      ...defaultBoot,
      isReset: true,
      paidProjects: readPaidProjects(),
    };
  }

  const localState = readLocalFunnelState();
  if (localState) {
    const isPaid =
      localState.session.paymentStatus === 'paid' ||
      localState.session.paymentStatus === 'proof_uploaded';

    if (isPaid) {
      const updatedPaid = savePaidProject(localState.session);
      clearLocalFunnelState();
      saveCurrentSessionId(null);
      clearStep4Progress();
      writeActiveModalSnapshot(null);
      return {
        ...defaultBoot,
        paidProjects: updatedPaid,
      };
    }

    const resumedModalStep = shouldResumeCommitmentModal(
      localState.session,
      Boolean(localState.modalOpen),
      localState.maxVisitedStep
    );
    const hasBlueprint = Boolean(
      localState.session.previewBlueprint || localState.session.previewHtml
    );
    const peakStage: Stage = hasBlueprint
      ? 'preview_ready'
      : localState.session.turnCount > 0
      ? 'scoping'
      : localState.stage === 'building_preview'
      ? 'scoping'
      : localState.stage || 'scoping';

    const initialStep: CommitmentStep =
      resumedModalStep || localState.currentStep || 'ownership_setup';
    const maxStep: CommitmentStep | null = resumedModalStep
      ? pickHighestCommitmentStep(localState.maxVisitedStep, resumedModalStep, initialStep) ||
        resumedModalStep
      : null;
    const shouldResumeModalAtPeak = Boolean(resumedModalStep);

    return {
      isReset: false,
      hydratedFromLocal: true,
      paidProjects: readPaidProjects(),
      savedStep4: null,
      stage: peakStage,
      session: localState.session,
      messages: localState.messages,
      modalOpen: shouldResumeModalAtPeak,
      modalInitialStep: initialStep,
      modalMaxStep: maxStep,
      briefDraft: localState.briefDraft
        ? { ...DEFAULT_BRIEF_DRAFT, ...localState.briefDraft }
        : { ...DEFAULT_BRIEF_DRAFT },
      triggeredFeature:
        localState.triggeredFeature ||
        localState.session.triggeredFeature ||
        'Proceed to Development',
      animateBlueprintWiring: peakStage !== 'preview_ready',
    };
  }

  return {
    ...defaultBoot,
    paidProjects: readPaidProjects(),
    savedStep4: readStep4Progress(),
  };
}

function buildOptimisticOpening(projectType: ProjectType): {
  session: ProjectSessionDTO;
  messages: ScopingMessageDTO[];
} {
  const now = new Date().toISOString();
  const selectionText =
    projectType === 'mobile_app'
      ? 'I want to build a Mobile App'
      : projectType === 'website'
      ? 'I want to build a Website'
      : 'I want Both (Website + Mobile App)';

  const promptText =
    projectType === 'mobile_app'
      ? 'What is this mobile app for?'
      : projectType === 'website'
      ? 'What is this website for?'
      : 'What are you building?';

  const defaultTitle =
    projectType === 'mobile_app'
      ? 'Custom Mobile App'
      : projectType === 'website'
      ? 'Custom Business Website'
      : 'Website & Mobile App Platform';

  return {
    session: {
      id: `pending_${Date.now()}`,
      referenceCode: 'PENDING',
      slug: 'pending',
      projectType,
      sectorHint: '',
      turnCount: 0,
      readinessPercent: 0,
      isReadyForPreview: false,
      extractedSpec: {
        businessName: '',
        projectTitle: defaultTitle,
        industry: 'Custom Software',
        coreSummary: '',
        targetUsers: 'Customers & Admin',
        platforms: projectType === 'website' ? 'Web' : 'Mobile & Web',
        keyModules: [],
        scopeAssuranceBadge: 'Full Custom Modules & Admin Controls Included',
        nigerianOperationalNotes: [],
      },
      previewHtml: '',
      previewBlueprint: null,
      hasPreview: false,
      previewGenerationCount: 0,
      triggeredFeature: '',
      ownershipMode: null,
      projectTitle: defaultTitle,
      ownerName: '',
      notifMethod: 'whatsapp',
      notifContact: '',
      notifDisplay: '',
      derivedEmail: '',
      contactCaptured: false,
      funnelStep: 'scoping',
      maxVisitedStep: 'scoping',
      launchTimeline: '',
      budgetRange: '',
      audioQualified: false,
      paymentStatus: 'unpaid',
      paymentChannel: '',
      paymentCurrency: 'NGN',
      paymentAmount: 0,
      amountNgn: 5000,
      anchorAmountNgn: 25000,
      korapayReference: '',
      proofUrl: '',
      stage1Published: false,
      hasStage1Prototype: false,
      stage1EngineerNotes: '',
      paidAt: null,
      createdAt: now,
      updatedAt: now,
    },
    messages: [
      { id: -1, role: 'user', content: selectionText, suggestedReplies: [], createdAt: now },
      { id: -2, role: 'assistant', content: 'Okay', suggestedReplies: [], createdAt: now },
      { id: -3, role: 'assistant', content: promptText, suggestedReplies: [], createdAt: now },
    ],
  };
}

export function FunnelHomePage() {
  const navigate = useNavigate();
  const [initialBoot] = useState<InitialFunnelBoot>(() => computeInitialFunnelBoot());

  const [config, setConfig] = useState<PublicPlatformConfig>(DEFAULT_CONFIG);
  const [stage, setStage] = useState<Stage>(initialBoot.stage);
  const [session, setSession] = useState<ProjectSessionDTO | null>(initialBoot.session);
  const [messages, setMessages] = useState<ScopingMessageDTO[]>(initialBoot.messages);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [buildingPreview, setBuildingPreview] = useState(false);
  const [animateBlueprintWiring, setAnimateBlueprintWiring] = useState(
    initialBoot.animateBlueprintWiring
  );
  const [cameBackFromBlueprint, setCameBackFromBlueprint] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [failedDraft, setFailedDraft] = useState<{ text: string; nonce: number } | null>(null);

  const [savedStep4, setSavedStep4] = useState<SavedStep4Progress | null>(initialBoot.savedStep4);
  const [paidProjects, setPaidProjects] = useState<SavedPaidProject[]>(initialBoot.paidProjects);
  const [modalOpen, setModalOpen] = useState(initialBoot.modalOpen);
  const [modalInitialStep, setModalInitialStep] = useState<CommitmentStep>(
    initialBoot.modalInitialStep
  );
  const [modalCurrentStep, setModalCurrentStep] = useState<CommitmentStep>(
    initialBoot.modalInitialStep
  );
  const [modalMaxStep, setModalMaxStep] = useState<CommitmentStep | null>(initialBoot.modalMaxStep);
  const [briefDraft, setBriefDraft] = useState<GuidedBriefDraft>(initialBoot.briefDraft);
  const [modalInitialExitView, setModalInitialExitView] = useState<ExitView>('none');
  const [triggeredFeature, setTriggeredFeature] = useState(initialBoot.triggeredFeature);

  // Stores in-flight fire-and-forget session creation promise so zero UI stall occurs on click
  const pendingSessionPromiseRef = useRef<Promise<ProjectSessionDTO> | null>(null);
  const activeFlowTokenRef = useRef(0);
  const optimisticMsgIdRef = useRef(-100);
  const userInteractionVersionRef = useRef(0);

  // Refs for unified Hardware Back guard + localStorage sync
  const stageRef = useRef<Stage>(stage);
  const modalOpenRef = useRef<boolean>(modalOpen);
  const sessionRef = useRef<ProjectSessionDTO | null>(session);
  const messagesRef = useRef<ScopingMessageDTO[]>(messages);
  const modalMaxStepRef = useRef<CommitmentStep | null>(modalMaxStep);
  const briefDraftRef = useRef<GuidedBriefDraft>(briefDraft);
  const triggeredFeatureRef = useRef<string>(triggeredFeature);
  const modalBackHandlerRef = useRef<(() => void) | null>(null);
  const scopingBackHandlerRef = useRef<(() => boolean) | null>(null);
  const backGuardArmedRef = useRef(false);
  const needsGestureRearmRef = useRef(true);

  useEffect(() => {
    initGlobalTelemetryLifecycle();
    if (initialBoot.hydratedFromLocal && initialBoot.session) {
      setTelemetrySessionId(initialBoot.session.id);
      recordTelemetryEvent(
        initialBoot.session.id,
        'page_hydrated_from_local',
        'lifecycle',
        initialBoot.modalOpen ? initialBoot.modalInitialStep : initialBoot.stage,
        {
          stage: initialBoot.stage,
          modalOpen: initialBoot.modalOpen,
          step: initialBoot.modalInitialStep,
        }
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Silently sync pending manual bank transfers on mount so Homepage card flips to Paid as soon as Admin confirms
  useEffect(() => {
    const pendingTransfers = initialBoot.paidProjects.filter(
      (proj) => proj.paymentStatus === 'proof_uploaded'
    );
    if (pendingTransfers.length === 0) return;
    let active = true;
    Promise.all(
      pendingTransfers.map((proj) =>
        fetchSession(proj.id)
          .then((res) => {
            if (!active) return;
            if (res.session.paymentStatus === 'paid') {
              const updated = savePaidProject(res.session);
              setPaidProjects(updated);
            }
          })
          .catch(() => {
            // Non-fatal: keep cached pending badge offline
          })
      )
    );
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    stageRef.current = stage;
    modalOpenRef.current = modalOpen;
    sessionRef.current = session;
    messagesRef.current = messages;
    modalMaxStepRef.current = modalMaxStep;
    briefDraftRef.current = briefDraft;
    triggeredFeatureRef.current = triggeredFeature;
    if (session && !session.id.startsWith('pending_')) {
      setTelemetrySessionId(session.id);
      if (
        stage === 'preview_ready' &&
        (session.hasPreview || Boolean(session.previewBlueprint) || Boolean(session.previewHtml))
      ) {
        const regPricing = getLocalizedStage4Pricing(
          session.visitorCountry,
          config?.commitmentFee || 5000
        );
        trackMetaCompleteRegistration(
          session.id,
          session.projectType,
          session.projectTitle || session.extractedSpec?.businessName,
          regPricing.commitmentAmount,
          regPricing.currency
        );
      }
    }
  }, [stage, modalOpen, session, messages, modalMaxStep, briefDraft, triggeredFeature, config?.commitmentFee]);

  const shouldArmBackGuard = stage !== 'entry' || modalOpen;

  const armHistoryGuard = useCallback((force = false) => {
    if (typeof window === 'undefined') return;
    if (stageRef.current === 'entry' && !modalOpenRef.current) return;
    const navState = (window.history.state as { aliaxNav?: string } | null)?.aliaxNav;
    if (force || navState !== 'active') {
      if (navState !== 'guard') {
        window.history.replaceState({ aliaxNav: 'guard' }, '');
      }
      window.history.pushState({ aliaxNav: 'active', ts: Date.now() }, '');
      backGuardArmedRef.current = true;
    }
  }, []);

  // Arm history guard whenever entering non-entry stage or opening modal
  useEffect(() => {
    if (shouldArmBackGuard) {
      armHistoryGuard(false);
    }
  }, [shouldArmBackGuard, armHistoryGuard]);

  // Chrome History Manipulation Intervention fix after page reload:
  // Re-arm with a genuine gesture-backed pushState on the very first user interaction.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onFirstGesture = () => {
      if (
        needsGestureRearmRef.current &&
        (stageRef.current !== 'entry' || modalOpenRef.current)
      ) {
        armHistoryGuard(true);
        needsGestureRearmRef.current = false;
      }
    };

    window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture, { capture: true });
      window.removeEventListener('touchstart', onFirstGesture, { capture: true });
      window.removeEventListener('keydown', onFirstGesture, { capture: true });
    };
  }, [armHistoryGuard]);

  // Continuous synchronous localStorage persistence of active funnel state
  useEffect(() => {
    if (!session) {
      clearLocalFunnelState();
      return;
    }
    if (session.paymentStatus === 'paid' || session.paymentStatus === 'proof_uploaded') {
      clearLocalFunnelState();
      return;
    }
    if (session.id.startsWith('pending_')) {
      return;
    }
    writeLocalFunnelState({
      session,
      messages,
      stage,
      modalOpen,
      currentStep: modalCurrentStep,
      maxVisitedStep: modalOpen || modalMaxStep ? modalMaxStep : null,
      briefDraft,
      triggeredFeature,
      updatedAt: Date.now(),
    });
  }, [session, messages, stage, modalOpen, modalCurrentStep, modalMaxStep, briefDraft, triggeredFeature]);

  // Single Unified Hardware Back (popstate) Handler
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onPopState = () => {
      userInteractionVersionRef.current += 1;

      if (modalOpenRef.current && modalBackHandlerRef.current) {
        modalBackHandlerRef.current();
        window.history.pushState({ aliaxNav: 'active', ts: Date.now() }, '');
        backGuardArmedRef.current = true;
        return;
      }

      if (modalOpenRef.current) {
        recordTelemetryEvent(
          sessionRef.current && !sessionRef.current.id.startsWith('pending_')
            ? sessionRef.current.id
            : null,
          'pressed_hardware_back',
          'navigation',
          stageRef.current,
          { fromStage: stageRef.current, toStage: stageRef.current, modalOpen: true }
        );
        writeActiveModalSnapshot(null);
        setModalOpen(false);
        window.history.pushState({ aliaxNav: 'active', ts: Date.now() }, '');
        backGuardArmedRef.current = true;
        return;
      }

      if (stageRef.current === 'preview_ready' || stageRef.current === 'building_preview') {
        const fromStage = stageRef.current;
        recordTelemetryEvent(
          sessionRef.current && !sessionRef.current.id.startsWith('pending_')
            ? sessionRef.current.id
            : null,
          'pressed_hardware_back',
          'navigation',
          fromStage,
          { fromStage, toStage: 'scoping', modalOpen: false }
        );
        setBuildingPreview(false);
        setCameBackFromBlueprint(true);
        setStage('scoping');
        window.history.pushState({ aliaxNav: 'active', ts: Date.now() }, '');
        backGuardArmedRef.current = true;
        return;
      }

      if (stageRef.current === 'scoping') {
        if (scopingBackHandlerRef.current && scopingBackHandlerRef.current()) {
          window.history.pushState({ aliaxNav: 'active', ts: Date.now() }, '');
          backGuardArmedRef.current = true;
          return;
        }
        const cur = sessionRef.current;
        recordTelemetryEvent(
          cur && !cur.id.startsWith('pending_') ? cur.id : null,
          'pressed_hardware_back',
          'navigation',
          'scoping',
          { fromStage: 'scoping', toStage: 'entry', modalOpen: false }
        );
        setCameBackFromBlueprint(false);
        if (!cur || (cur.turnCount === 0 && !cur.hasPreview)) {
          activeFlowTokenRef.current += 1;
          pendingSessionPromiseRef.current = null;
          saveCurrentSessionId(null);
          clearLocalFunnelState();
          setSession(null);
          setMessages([]);
        }
        setStage('entry');
        backGuardArmedRef.current = false;
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Background config + paid projects + legacy fallback sync (NEVER overrides local navigation/progress)
  useEffect(() => {
    if (!session?.visitorCountry && stage !== 'preview_ready' && stage !== 'building_preview') {
      return;
    }
    preloadGeoAudio(session?.visitorCountry, config.audioUrl);
  }, [session?.visitorCountry, config.audioUrl, stage]);

  useEffect(() => {
    let active = true;
    const mountFlowToken = activeFlowTokenRef.current;

    const init = async () => {
      const initialPaid = readPaidProjects();
      if (initialPaid.length > 0) {
        void Promise.all(
          initialPaid.map(async (paidItem) => {
            try {
              const res = await fetchSession(paidItem.id);
              if (
                res.session.paymentStatus === 'paid' ||
                res.session.paymentStatus === 'proof_uploaded'
              ) {
                savePaidProject(res.session);
              }
            } catch {
              // Keep cached paid project entry if background refresh fails
            }
          })
        ).then(() => {
          if (active) {
            setPaidProjects(readPaidProjects());
          }
        });
      }

      void fetchPublicConfig()
        .then(({ config: remoteCfg }) => {
          if (active) setConfig(remoteCfg);
        })
        .catch(() => {
          // Keep safe defaults
        });

      if (initialBoot.isReset) {
        return;
      }

      // If already hydrated from localStorage, NEVER override stage/modal/step/messages.
      // Silently check if payment settled OR if the session was deleted on the server (404).
      if (initialBoot.hydratedFromLocal) {
        const localSessionId = initialBoot.session?.id;
        if (localSessionId && !localSessionId.startsWith('pending_')) {
          try {
            const data = await fetchSession(localSessionId);
            if (!active || activeFlowTokenRef.current !== mountFlowToken) return;
            if (
              data.session.paymentStatus === 'paid' ||
              data.session.paymentStatus === 'proof_uploaded'
            ) {
              const updatedPaid = savePaidProject(data.session);
              saveCurrentSessionId(null);
              clearStep4Progress();
              writeActiveModalSnapshot(null);
              clearLocalFunnelState();
              setPaidProjects(updatedPaid);
              setSavedStep4(null);
              setSession(null);
              setMessages([]);
              setModalOpen(false);
              setModalMaxStep(null);
              modalMaxStepRef.current = null;
              setStage('entry');
            }
          } catch (err) {
            if (!active || activeFlowTokenRef.current !== mountFlowToken) return;
            if (isSessionNotFoundError(err)) {
              // Stale deleted session in localStorage: clear cleanly and give the user a fresh entry screen
              saveCurrentSessionId(null);
              clearStep4Progress();
              writeActiveModalSnapshot(null);
              clearLocalFunnelState();
              setTelemetrySessionId(null);
              setSavedStep4(null);
              setSession(null);
              setMessages([]);
              setModalOpen(false);
              setModalMaxStep(null);
              modalMaxStepRef.current = null;
              setStage('entry');
            }
            // Keep local state intact on transient network errors
          }
        }
        return;
      }

      // Legacy fallback: only if localState was empty and storedSessionId exists
      const activeSnapshot = readActiveModalSnapshot();
      const storedSessionId = activeSnapshot?.sessionId || readCurrentSessionId();

      if (storedSessionId) {
        try {
          const data = await fetchSession(storedSessionId);
          if (
            !active ||
            userInteractionVersionRef.current > 0 ||
            activeFlowTokenRef.current !== mountFlowToken
          ) {
            return;
          }

          if (data.session.paymentStatus === 'paid' || data.session.paymentStatus === 'proof_uploaded') {
            const updatedPaid = savePaidProject(data.session);
            saveCurrentSessionId(null);
            clearStep4Progress();
            writeActiveModalSnapshot(null);
            clearLocalFunnelState();
            setPaidProjects(updatedPaid);
            setSavedStep4(null);
            setSession(null);
            setMessages([]);
            setModalOpen(false);
            setStage('entry');
            return;
          }

          setSession(data.session);
          setMessages(data.messages);
          setConfig(data.config);

          const restoredStage: 'scoping' | 'preview_ready' =
            data.session.previewBlueprint || data.session.previewHtml ? 'preview_ready' : 'scoping';
          setStage(restoredStage);

          const peakStep = shouldResumeCommitmentModal(
            data.session,
            Boolean(activeSnapshot?.sessionId),
            activeSnapshot?.maxVisitedStep
          );
          if (peakStep) {
            setModalInitialStep(peakStep);
            setModalCurrentStep(peakStep);
            setModalMaxStep(
              pickHighestCommitmentStep(activeSnapshot?.maxVisitedStep, peakStep) || peakStep
            );
            setModalInitialExitView('none');
            setTriggeredFeature(
              data.session.triggeredFeature || activeSnapshot?.triggeredFeature || 'Proceed to Development'
            );
            setModalOpen(true);
          }
          return;
        } catch (err) {
          saveCurrentSessionId(null);
          if (isSessionNotFoundError(err)) {
            writeActiveModalSnapshot(null);
            clearStep4Progress();
            clearLocalFunnelState();
            setTelemetrySessionId(null);
          }
        }
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [initialBoot]);

  // Synchronous 0-lag entry tap: transition immediately and create D1 session fire-and-forget
  const handleSelectPreset = (projectType: ProjectType) => {
    userInteractionVersionRef.current += 1;
    needsGestureRearmRef.current = false;
    setErrorBanner('');
    setCameBackFromBlueprint(false);
    const flowToken = ++activeFlowTokenRef.current;
    const optimistic = buildOptimisticOpening(projectType);

    setSession(optimistic.session);
    setMessages(optimistic.messages);
    setModalCurrentStep('ownership_setup');
    setModalMaxStep(null);
    modalMaxStepRef.current = null;
    const freshDraft: GuidedBriefDraft = { ...DEFAULT_BRIEF_DRAFT };
    setBriefDraft(freshDraft);
    briefDraftRef.current = freshDraft;
    stageRef.current = 'scoping';
    setStage('scoping');
    armHistoryGuard(false);
    trackMetaViewContent(
      optimistic.session.id.startsWith('pending_') ? getVisitorId() : optimistic.session.id,
      projectType
    );

    const createPromise = createScopingSession(projectType).then((data) => {
      if (activeFlowTokenRef.current === flowToken) {
        saveCurrentSessionId(data.session.id);
        setSession((prev) => (prev && prev.id.startsWith('pending_') ? data.session : prev || data.session));
        setConfig(data.config);
        // Only sync server seed messages if user has not already started typing Turn 1
        setMessages((prev) => (prev.length <= 3 ? data.messages : prev));
        logFunnelTelemetry(data.session.id, 'selected_project_preset', 'entry', 'entry', {
          projectType,
        });
      }
      return data.session;
    });

    createPromise.catch((err) => {
      if (activeFlowTokenRef.current === flowToken) {
        setErrorBanner(err instanceof Error ? err.message : 'Connection error — please retry.');
        setStage('entry');
        setSession(null);
        setMessages([]);
      }
    });

    pendingSessionPromiseRef.current = createPromise;
  };

  const handleResumeSavedStep4 = async () => {
    if (!savedStep4) return;
    userInteractionVersionRef.current += 1;
    needsGestureRearmRef.current = false;
    setErrorBanner('');

    const applyResumedSession = (
      targetSession: ProjectSessionDTO,
      targetMessages: ScopingMessageDTO[],
      targetConfig: PublicPlatformConfig
    ) => {
      if (targetSession.paymentStatus === 'paid' || targetSession.paymentStatus === 'proof_uploaded') {
        const updatedPaid = savePaidProject(targetSession);
        setPaidProjects(updatedPaid);
        clearStep4Progress();
        clearLocalFunnelState();
        setSavedStep4(null);
        setModalOpen(false);
        navigate(`/project/${targetSession.slug}`);
        return;
      }
      const peakStep =
        resolvePeakCommitmentStep(targetSession, savedStep4.maxVisitedStep || savedStep4.step) ||
        'ownership_setup';
      const restoredStage: 'scoping' | 'preview_ready' =
        targetSession.previewBlueprint || targetSession.previewHtml ? 'preview_ready' : 'scoping';
      saveCurrentSessionId(targetSession.id);
      setSession(targetSession);
      setMessages(targetMessages);
      setConfig(targetConfig);
      stageRef.current = restoredStage;
      modalOpenRef.current = true;
      setStage(restoredStage);
      setModalInitialStep(peakStep);
      setModalCurrentStep(peakStep);
      setModalMaxStep(
        pickHighestCommitmentStep(savedStep4.maxVisitedStep, savedStep4.step, peakStep) || peakStep
      );
      setModalInitialExitView('none');
      setTriggeredFeature(targetSession.triggeredFeature || 'Resume Stage-1 Setup');
      setModalOpen(true);
      armHistoryGuard(false);
    };

    const localState = readLocalFunnelState();
    const localSessionMatch =
      session && session.id === savedStep4.sessionId
        ? session
        : localState?.session?.id === savedStep4.sessionId
        ? localState.session
        : null;

    if (localSessionMatch) {
      const localMessages =
        session && session.id === savedStep4.sessionId
          ? messages
          : localState?.messages || [];
      applyResumedSession(localSessionMatch, localMessages, config);
      // Silently refresh in background without blocking the user
      void fetchSession(savedStep4.sessionId)
        .then((data) => {
          if (data.session.paymentStatus === 'paid' || data.session.paymentStatus === 'proof_uploaded') {
            applyResumedSession(data.session, data.messages, data.config);
            return;
          }
          setSession((prev) => (prev && prev.id === data.session.id ? { ...prev, ...data.session } : prev));
          setConfig(data.config);
        })
        .catch((err) => {
          if (isSessionNotFoundError(err)) {
            clearStep4Progress();
            saveCurrentSessionId(null);
            writeActiveModalSnapshot(null);
            clearLocalFunnelState();
            setTelemetrySessionId(null);
            setSavedStep4(null);
            setModalOpen(false);
            setModalMaxStep(null);
            modalMaxStepRef.current = null;
            setSession(null);
            setMessages([]);
            setStage('entry');
          }
        });
      return;
    }

    try {
      const data = await fetchSession(savedStep4.sessionId);
      applyResumedSession(data.session, data.messages, data.config);
    } catch {
      clearStep4Progress();
      setSavedStep4(null);
    }
  };

  const handleDismissSavedStep4 = () => {
    userInteractionVersionRef.current += 1;
    clearStep4Progress();
    saveCurrentSessionId(null);
    setSavedStep4(null);
  };

  const resolveActiveSessionId = async (): Promise<string | null> => {
    if (session && !session.id.startsWith('pending_')) {
      return session.id;
    }
    if (pendingSessionPromiseRef.current) {
      const created = await pendingSessionPromiseRef.current;
      return created.id;
    }
    return null;
  };

  const handleSendMessage = async (content: string) => {
    if (!session) return;
    userInteractionVersionRef.current += 1;
    setErrorBanner('');
    setFailedDraft(null);
    const flowToken = activeFlowTokenRef.current;
    const waitMs = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
    const startedAt = Date.now();

    optimisticMsgIdRef.current -= 1;
    const optimisticId = optimisticMsgIdRef.current;
    const optimisticUser: ScopingMessageDTO = {
      id: optimisticId,
      role: 'user',
      content,
      suggestedReplies: [],
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setSendingMessage(true);

    try {
      const targetId = await resolveActiveSessionId();
      if (!targetId) throw new Error('Session unavailable — please restart.');
      let res;
      try {
        res = await sendScopingMessage(targetId, content);
      } catch (sendErr) {
        if (!isSessionNotFoundError(sendErr)) throw sendErr;
        const created = await createScopingSession(session.projectType);
        if (activeFlowTokenRef.current !== flowToken) return;
        saveCurrentSessionId(created.session.id);
        setTelemetrySessionId(created.session.id);
        setConfig(created.config);
        writeActiveModalSnapshot(null);
        clearStep4Progress();
        setModalOpen(false);
        setModalMaxStep(null);
        modalMaxStepRef.current = null;
        setSession(created.session);
        setMessages(created.messages);
        res = await sendScopingMessage(created.session.id, content);
      }
      if (activeFlowTokenRef.current !== flowToken) return;

      // Fast, responsive minimum review pause so responses land crisply
      const minReviewMs = 350;
      const elapsed = Date.now() - startedAt;
      if (elapsed < minReviewMs) {
        await waitMs(minReviewMs - elapsed);
        if (activeFlowTokenRef.current !== flowToken) return;
      }

      setSession(res.session);
      setMessages(res.messages);
    } catch (err) {
      if (activeFlowTokenRef.current === flowToken) {
        if (isSessionNotFoundError(err)) {
          saveCurrentSessionId(null);
          clearStep4Progress();
          writeActiveModalSnapshot(null);
          clearLocalFunnelState();
          setTelemetrySessionId(null);
          setModalOpen(false);
          setModalMaxStep(null);
          modalMaxStepRef.current = null;
          setSession(null);
          setMessages([]);
          setStage('entry');
          setErrorBanner('Your previous session expired. Tap below to start a fresh one.');
        } else {
          setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
          setFailedDraft({ text: content, nonce: Date.now() });
          setErrorBanner(err instanceof Error ? err.message : 'Message failed — please send again.');
        }
      }
    } finally {
      if (activeFlowTokenRef.current === flowToken) {
        setSendingMessage(false);
      }
    }
  };

  const handleContinueActiveProject = () => {
    if (!session) return;
    userInteractionVersionRef.current += 1;
    needsGestureRearmRef.current = false;
    setErrorBanner('');
    setCameBackFromBlueprint(false);
    const hasPreview = Boolean(session.hasPreview && (session.previewBlueprint || session.previewHtml));
    const peakStep = shouldResumeCommitmentModal(session, Boolean(modalMaxStep), modalMaxStep);
    recordTelemetryEvent(
      session.id.startsWith('pending_') ? null : session.id,
      'clicked_continue_active_project',
      'funnel',
      'entry',
      { targetStage: hasPreview ? 'preview_ready' : 'scoping', peakStep: peakStep || '' }
    );

    const targetStage: Stage = hasPreview ? 'preview_ready' : 'scoping';
    if (hasPreview) {
      setAnimateBlueprintWiring(false);
    }
    stageRef.current = targetStage;
    setStage(targetStage);

    if (peakStep) {
      modalOpenRef.current = true;
      setModalInitialStep(peakStep);
      setModalCurrentStep(peakStep);
      setModalMaxStep((prev) => pickHighestCommitmentStep(prev, peakStep) || peakStep);
      setModalInitialExitView('none');
      setTriggeredFeature(session.triggeredFeature || 'Proceed to Development');
      setModalOpen(true);
    }
    armHistoryGuard(false);
  };

  const handleClearAndStartFresh = (projectType: ProjectType) => {
    userInteractionVersionRef.current += 1;
    const prevSessionId = session && !session.id.startsWith('pending_') ? session.id : null;
    recordTelemetryEvent(
      prevSessionId,
      'clicked_start_fresh_project',
      'funnel',
      'entry',
      { projectType }
    );
    void flushTelemetryQueue(prevSessionId, false);
    setTelemetrySessionId(null);
    activeFlowTokenRef.current += 1;
    pendingSessionPromiseRef.current = null;
    saveCurrentSessionId(null);
    clearStep4Progress();
    writeActiveModalSnapshot(null);
    clearLocalFunnelState();
    setSavedStep4(null);
    setModalOpen(false);
    setCameBackFromBlueprint(false);
    setSession(null);
    setMessages([]);
    handleSelectPreset(projectType);
  };

  const runPreviewGeneration = async (forceRegenerate = false, overrideSessionId?: string) => {
    userInteractionVersionRef.current += 1;
    needsGestureRearmRef.current = false;
    setErrorBanner('');
    setCameBackFromBlueprint(false);

    // Credit-smart return: if blueprint already exists and not forced, return straight to it
    if (!forceRegenerate && session?.hasPreview && (session.previewBlueprint || session.previewHtml)) {
      setAnimateBlueprintWiring(false);
      stageRef.current = 'preview_ready';
      setStage('preview_ready');
      armHistoryGuard(false);
      return;
    }

    const targetId = overrideSessionId || (await resolveActiveSessionId());
    if (!targetId) return;

    setAnimateBlueprintWiring(true);
    stageRef.current = 'building_preview';
    setStage('building_preview');
    armHistoryGuard(false);
    setBuildingPreview(true);
    logFunnelTelemetry(targetId, 'started_preview_generation', 'preview', 'building_preview');

    // Brief 1.85s CAD sketch theatre before live line-by-line JSON blueprint wiring
    const theatreMin = 1850;
    const minWait = new Promise<void>((resolve) => setTimeout(resolve, theatreMin));

    try {
      const [res] = await Promise.all([
        generateFrontPreviewRequest(targetId, forceRegenerate),
        minWait,
      ]);
      setSession(res.session);
      setStage('preview_ready');
      logFunnelTelemetry(targetId, 'viewed_live_front_preview', 'preview', 'preview_ready');
    } catch (err) {
      if (isSessionNotFoundError(err)) {
        saveCurrentSessionId(null);
        clearStep4Progress();
        writeActiveModalSnapshot(null);
        clearLocalFunnelState();
        setTelemetrySessionId(null);
        setModalOpen(false);
        setModalMaxStep(null);
        modalMaxStepRef.current = null;
        setSession(null);
        setMessages([]);
        setStage('entry');
        setErrorBanner('Your previous session expired. Tap below to start a fresh one.');
      } else {
        setErrorBanner(err instanceof Error ? err.message : 'Preview generation failed');
        setStage('scoping');
      }
    } finally {
      setBuildingPreview(false);
    }
  };

  const handleCompleteBrief = async (payload: StructuredBriefPayload) => {
    if (!session) return;
    userInteractionVersionRef.current += 1;
    setErrorBanner('');
    setCameBackFromBlueprint(false);
    const flowToken = activeFlowTokenRef.current;
    setSendingMessage(true);

    try {
      const targetId = await resolveActiveSessionId();
      if (!targetId) throw new Error('Session unavailable — please restart.');

      let res;
      let nextTargetId = targetId;
      try {
        res = await submitStructuredBrief(targetId, payload);
      } catch (submitErr) {
        if (!isSessionNotFoundError(submitErr)) throw submitErr;
        const created = await createScopingSession(session.projectType);
        if (activeFlowTokenRef.current !== flowToken) return;
        nextTargetId = created.session.id;
        saveCurrentSessionId(nextTargetId);
        setTelemetrySessionId(nextTargetId);
        setConfig(created.config);
        writeActiveModalSnapshot(null);
        clearStep4Progress();
        setModalOpen(false);
        setModalMaxStep(null);
        modalMaxStepRef.current = null;
        setSession(created.session);
        setMessages(created.messages);
        res = await submitStructuredBrief(nextTargetId, payload);
      }

      if (activeFlowTokenRef.current !== flowToken) return;
      setSession(res.session);
      setMessages(res.messages);
      setSendingMessage(false);
      await runPreviewGeneration(false, nextTargetId);
    } catch (err) {
      if (activeFlowTokenRef.current === flowToken) {
        setSendingMessage(false);
        if (isSessionNotFoundError(err)) {
          saveCurrentSessionId(null);
          clearStep4Progress();
          writeActiveModalSnapshot(null);
          clearLocalFunnelState();
          setTelemetrySessionId(null);
          setModalOpen(false);
          setModalMaxStep(null);
          modalMaxStepRef.current = null;
          setSession(null);
          setMessages([]);
          setStage('entry');
          setErrorBanner('Your previous session expired. Tap below to start a fresh one.');
        } else {
          setErrorBanner(err instanceof Error ? err.message : 'Unable to save brief — please retry.');
        }
      }
    }
  };

  const handleUpdateBlueprintWithMessage = async (changeNote: string) => {
    if (!session) return;
    userInteractionVersionRef.current += 1;
    recordTelemetryEvent(
      session.id.startsWith('pending_') ? null : session.id,
      'submitted_blueprint_edit_note',
      'funnel',
      'scoping',
      { length: changeNote.length }
    );
    setErrorBanner('');
    const flowToken = activeFlowTokenRef.current;
    optimisticMsgIdRef.current -= 1;

    const optimisticUser: ScopingMessageDTO = {
      id: optimisticMsgIdRef.current,
      role: 'user',
      content: changeNote,
      suggestedReplies: [],
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setSendingMessage(true);

    try {
      const targetId = await resolveActiveSessionId();
      if (!targetId) throw new Error('Session unavailable — please restart.');
      let res;
      let nextTargetId = targetId;
      let replacedSession = false;
      try {
        res = await sendScopingMessage(targetId, changeNote);
      } catch (sendErr) {
        if (!isSessionNotFoundError(sendErr)) throw sendErr;
        const created = await createScopingSession(session.projectType);
        if (activeFlowTokenRef.current !== flowToken) return;
        nextTargetId = created.session.id;
        replacedSession = true;
        saveCurrentSessionId(nextTargetId);
        setTelemetrySessionId(nextTargetId);
        setConfig(created.config);
        writeActiveModalSnapshot(null);
        clearStep4Progress();
        setModalOpen(false);
        setModalMaxStep(null);
        modalMaxStepRef.current = null;
        setSession(created.session);
        setMessages(created.messages);
        res = await sendScopingMessage(nextTargetId, changeNote);
      }
      if (activeFlowTokenRef.current !== flowToken) return;
      setSession(res.session);
      setMessages(res.messages);
      setSendingMessage(false);
      setCameBackFromBlueprint(false);
      if (replacedSession && !res.session.isReadyForPreview) {
        setStage('scoping');
        return;
      }
      await runPreviewGeneration(true, nextTargetId);
    } catch (err) {
      if (activeFlowTokenRef.current === flowToken) {
        setSendingMessage(false);
        if (isSessionNotFoundError(err)) {
          saveCurrentSessionId(null);
          clearStep4Progress();
          writeActiveModalSnapshot(null);
          clearLocalFunnelState();
          setTelemetrySessionId(null);
          setModalOpen(false);
          setModalMaxStep(null);
          modalMaxStepRef.current = null;
          setSession(null);
          setMessages([]);
          setStage('entry');
          setErrorBanner('Your previous session expired. Tap below to start a fresh one.');
        } else {
          setErrorBanner(err instanceof Error ? err.message : 'Update failed — please try again.');
        }
      }
    }
  };

  const handleEnterMainSystem = useCallback(
    (featureLabel: string) => {
      userInteractionVersionRef.current += 1;
      needsGestureRearmRef.current = false;
      const peakStep = session
        ? resolvePeakCommitmentStep(session, modalMaxStepRef.current)
        : null;
      const targetStep: CommitmentStep = peakStep || 'ownership_setup';
      setTriggeredFeature(featureLabel);
      setModalInitialStep(targetStep);
      setModalCurrentStep(targetStep);
      setModalMaxStep((prev) => pickHighestCommitmentStep(prev, targetStep) || targetStep);
      setModalInitialExitView('none');
      modalOpenRef.current = true;
      setModalOpen(true);
      armHistoryGuard(false);
    },
    [armHistoryGuard, session]
  );

  const handleUiBackFromBlueprint = () => {
    userInteractionVersionRef.current += 1;
    recordTelemetryEvent(
      session && !session.id.startsWith('pending_') ? session.id : null,
      'clicked_ui_back_from_blueprint',
      'navigation',
      'preview_ready'
    );
    setBuildingPreview(false);
    setCameBackFromBlueprint(true);
    setStage('scoping');
  };

  const registerScopingBackHandler = useCallback((fn: (() => boolean) | null) => {
    scopingBackHandlerRef.current = fn;
  }, []);

  const handleBriefDraftChange = useCallback((next: GuidedBriefDraft) => {
    briefDraftRef.current = next;
    setBriefDraft(next);
  }, []);

  const handleUiBackFromScoping = () => {
    userInteractionVersionRef.current += 1;
    if (scopingBackHandlerRef.current && scopingBackHandlerRef.current()) {
      return;
    }
    recordTelemetryEvent(
      session && !session.id.startsWith('pending_') ? session.id : null,
      'clicked_ui_back_from_scoping',
      'navigation',
      'scoping'
    );
    setCameBackFromBlueprint(false);
    if (!session || (session.turnCount === 0 && !session.hasPreview)) {
      activeFlowTokenRef.current += 1;
      pendingSessionPromiseRef.current = null;
      saveCurrentSessionId(null);
      clearLocalFunnelState();
      setSession(null);
      setMessages([]);
    }
    setStage('entry');
  };

  const handleUiCloseModal = () => {
    userInteractionVersionRef.current += 1;
    writeActiveModalSnapshot(null);
    setModalOpen(false);
  };

  const registerModalBackHandler = useCallback((fn: (() => void) | null) => {
    modalBackHandlerRef.current = fn;
  }, []);

  const handleModalStepChange = useCallback(
    (step: CommitmentStep, maxStep: CommitmentStep) => {
      userInteractionVersionRef.current += 1;
      const nextMax =
        pickHighestCommitmentStep(modalMaxStepRef.current, maxStep) || maxStep;
      modalMaxStepRef.current = nextMax;
      setModalCurrentStep(step);
      setModalMaxStep(nextMax);

      const curSession = sessionRef.current;
      if (
        curSession &&
        !curSession.id.startsWith('pending_') &&
        curSession.paymentStatus !== 'paid' &&
        curSession.paymentStatus !== 'proof_uploaded'
      ) {
        writeLocalFunnelState({
          session: curSession,
          messages: messagesRef.current,
          stage: stageRef.current,
          modalOpen: modalOpenRef.current,
          currentStep: step,
          maxVisitedStep: nextMax,
          triggeredFeature: triggeredFeatureRef.current,
          updatedAt: Date.now(),
        });
      }
    },
    []
  );

  return (
    <div
      className={`funnel-viewport ${
        stage === 'entry' || stage === 'scoping'
          ? 'funnel-viewport-entry'
          : 'funnel-viewport-blueprint'
      }`}
    >
      {errorBanner && (
        <div role="alert" className="funnel-error-toast">
          {errorBanner}
        </div>
      )}

      {stage === 'entry' && (
        <PresetEntryStage
          config={config}
          savedStep4={savedStep4}
          paidProjects={paidProjects}
          activeSession={session && (session.turnCount > 0 || session.hasPreview) ? session : null}
          onSelectPreset={handleSelectPreset}
          onContinueActiveProject={handleContinueActiveProject}
          onClearAndStartFresh={handleClearAndStartFresh}
          onResumeSavedStep4={handleResumeSavedStep4}
          onDismissSavedStep4={handleDismissSavedStep4}
        />
      )}

      {stage === 'scoping' && session && (
        <ScopingArchitectChat
          session={session}
          config={config}
          sending={sendingMessage}
          returnedFromBlueprint={cameBackFromBlueprint}
          failedDraft={failedDraft}
          onConsumeFailedDraft={() => setFailedDraft(null)}
          briefDraft={briefDraft}
          onBriefDraftChange={handleBriefDraftChange}
          registerBackHandler={registerScopingBackHandler}
          onCompleteBrief={handleCompleteBrief}
          onSendMessage={handleSendMessage}
          onUpdateBlueprint={handleUpdateBlueprintWithMessage}
          onGeneratePreview={() => void runPreviewGeneration(false)}
          onBackToPresets={handleUiBackFromScoping}
        />
      )}

      {(stage === 'building_preview' || stage === 'preview_ready') && session && (
        <BuildTheatreAndPreview
          session={session}
          config={config}
          isBuilding={buildingPreview}
          animateWiring={animateBlueprintWiring}
          onSessionUpdated={(updated) =>
            setSession((prev) =>
              prev
                ? {
                    ...prev,
                    ...updated,
                    previewHtml: updated.previewHtml ?? prev.previewHtml,
                    previewBlueprint: updated.previewBlueprint ?? prev.previewBlueprint,
                  }
                : updated
            )
          }
          onEnterMainSystem={handleEnterMainSystem}
          onBackToChat={handleUiBackFromBlueprint}
        />
      )}

      {session && !session.id.startsWith('pending_') && (
        <ProjectCommitmentModal
          open={modalOpen}
          session={session}
          config={config}
          initialStep={modalInitialStep}
          initialExitView={modalInitialExitView}
          triggeredFeature={triggeredFeature}
          registerBackHandler={registerModalBackHandler}
          onStepChange={handleModalStepChange}
          onClose={handleUiCloseModal}
          onSessionMissing={() => {
            saveCurrentSessionId(null);
            clearStep4Progress();
            writeActiveModalSnapshot(null);
            clearLocalFunnelState();
            setTelemetrySessionId(null);
            setSavedStep4(null);
            setModalOpen(false);
            setModalMaxStep(null);
            modalMaxStepRef.current = null;
            setSession(null);
            setMessages([]);
            setStage('entry');
            setErrorBanner('Your previous session expired. Tap below to start a fresh one.');
          }}
          onSessionUpdated={(updated) =>
            setSession((prev) =>
              prev
                ? {
                    ...prev,
                    ...updated,
                    previewHtml: updated.previewHtml ?? prev.previewHtml,
                    previewBlueprint: updated.previewBlueprint ?? prev.previewBlueprint,
                  }
                : updated
            )
          }
        />
      )}
    </div>
  );
}
