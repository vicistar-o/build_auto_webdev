import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type {
  CommitmentStep,
  ExitView,
  ProjectSessionDTO,
  ProjectType,
  PublicPlatformConfig,
  SavedStep4Progress,
  ScopingMessageDTO,
} from '../types';
import {
  clearStep4Progress,
  createScopingSession,
  fetchPublicConfig,
  fetchSession,
  generateFrontPreviewRequest,
  logFunnelTelemetry,
  readActiveModalSnapshot,
  readCurrentSessionId,
  readStep4Progress,
  saveCurrentSessionId,
  sendScopingMessage,
  writeActiveModalSnapshot,
} from '../lib/api';
import { PresetEntryStage } from '../components/PresetEntryStage';
import { ScopingArchitectChat } from '../components/ScopingArchitectChat';
import { BuildTheatreAndPreview } from '../components/BuildTheatreAndPreview';
import { ProjectCommitmentModal } from '../components/ProjectCommitmentModal';

const DEFAULT_CONFIG: PublicPlatformConfig = {
  commitmentFee: 5000,
  standardAnchorFee: 25000,
  textGateEnabled: false,
  audioEnabled: true,
  simulatedFailureEnabled: false,
  audioUrl: '/audio/final-cta.mp3',
  adminWhatsapp: '2349037430356',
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
      ? 'What should this mobile app do, and who will use it?'
      : projectType === 'website'
      ? 'What should this website do, and who is it for?'
      : 'What should this website and mobile app do, and who are they for?';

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
      audioQualified: false,
      paymentStatus: 'unpaid',
      paymentChannel: '',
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

  const [config, setConfig] = useState<PublicPlatformConfig>(DEFAULT_CONFIG);
  const [stage, setStage] = useState<Stage>('entry');
  const [session, setSession] = useState<ProjectSessionDTO | null>(null);
  const [messages, setMessages] = useState<ScopingMessageDTO[]>([]);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [buildingPreview, setBuildingPreview] = useState(false);
  const [animateBlueprintWiring, setAnimateBlueprintWiring] = useState(true);
  const [errorBanner, setErrorBanner] = useState('');

  const [savedStep4, setSavedStep4] = useState<SavedStep4Progress | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialStep, setModalInitialStep] = useState<CommitmentStep>('ownership_setup');
  const [modalInitialExitView, setModalInitialExitView] = useState<ExitView>('none');
  const [triggeredFeature, setTriggeredFeature] = useState('Main Working System');

  // Stores in-flight fire-and-forget session creation promise so zero UI stall occurs on click
  const pendingSessionPromiseRef = useRef<Promise<ProjectSessionDTO> | null>(null);
  const activeFlowTokenRef = useRef(0);

  // Hydrate config + active session / modal snapshot on mount or reload
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const { config: remoteCfg } = await fetchPublicConfig();
        if (active) setConfig(remoteCfg);
      } catch {
        // Keep safe defaults
      }

      const params = new URLSearchParams(window.location.search);
      if (params.get('new') === '1' || params.get('reset') === '1') {
        saveCurrentSessionId(null);
        clearStep4Progress();
        writeActiveModalSnapshot(null);
        window.history.replaceState(null, '', '/');
        if (active) {
          setSavedStep4(null);
          setSession(null);
          setMessages([]);
          setStage('entry');
        }
        return;
      }

      const activeSnapshot = readActiveModalSnapshot();
      const storedSessionId = activeSnapshot?.sessionId || readCurrentSessionId();

      if (storedSessionId) {
        try {
          const data = await fetchSession(storedSessionId);
          if (!active) return;

          if (data.session.paymentStatus === 'paid' || data.session.paymentStatus === 'proof_uploaded') {
            clearStep4Progress();
            navigate(`/project/${data.session.slug}`, { replace: true });
            return;
          }

          setSession(data.session);
          setMessages(data.messages);
          setConfig(data.config);

          if (data.session.previewBlueprint || data.session.previewHtml) {
            setStage('preview_ready');
          } else {
            setStage('scoping');
          }

          if (activeSnapshot && activeSnapshot.modalOpen) {
            setModalInitialStep(activeSnapshot.currentStep);
            setModalInitialExitView(activeSnapshot.exitView || 'none');
            setTriggeredFeature(activeSnapshot.triggeredFeature || 'Main Working System');
            setModalOpen(true);
          }
          return;
        } catch {
          saveCurrentSessionId(null);
        }
      }

      if (active) {
        setSavedStep4(readStep4Progress());
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [navigate]);

  // Synchronous 0-lag entry tap: transition immediately and create D1 session fire-and-forget
  const handleSelectPreset = (projectType: ProjectType) => {
    setErrorBanner('');
    const flowToken = ++activeFlowTokenRef.current;
    const optimistic = buildOptimisticOpening(projectType);

    setSession(optimistic.session);
    setMessages(optimistic.messages);
    setStage('scoping');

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
    setErrorBanner('');
    try {
      const data = await fetchSession(savedStep4.sessionId);
      if (data.session.paymentStatus === 'paid' || data.session.paymentStatus === 'proof_uploaded') {
        clearStep4Progress();
        navigate(`/project/${data.session.slug}`);
        return;
      }
      saveCurrentSessionId(data.session.id);
      setSession(data.session);
      setMessages(data.messages);
      setConfig(data.config);
      setStage(data.session.previewBlueprint || data.session.previewHtml ? 'preview_ready' : 'scoping');
      setModalInitialStep('final_commitment');
      setModalInitialExitView('none');
      setTriggeredFeature('Resume Stage-1 Setup');
      setModalOpen(true);
    } catch {
      clearStep4Progress();
      setSavedStep4(null);
    }
  };

  const handleDismissSavedStep4 = () => {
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
    setErrorBanner('');
    const flowToken = activeFlowTokenRef.current;
    const waitMs = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
    const startedAt = Date.now();

    const optimisticUser: ScopingMessageDTO = {
      id: Date.now(),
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
      const res = await sendScopingMessage(targetId, content);
      if (activeFlowTokenRef.current !== flowToken) return;

      // Calm, deliberate minimum review pause so the brief feels reviewed by a real desk
      const minReviewMs = 1850;
      const elapsed = Date.now() - startedAt;
      if (elapsed < minReviewMs) {
        await waitMs(minReviewMs - elapsed);
        if (activeFlowTokenRef.current !== flowToken) return;
      }

      setSession(res.session);
      setMessages(res.messages);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Message failed — please send again.');
    } finally {
      if (activeFlowTokenRef.current === flowToken) {
        setSendingMessage(false);
      }
    }
  };

  const runPreviewGeneration = async (forceRegenerate = false) => {
    setErrorBanner('');

    // Credit-smart return: if blueprint already exists and not forced, return straight to it
    if (!forceRegenerate && session?.hasPreview && (session.previewBlueprint || session.previewHtml)) {
      setAnimateBlueprintWiring(false);
      setStage('preview_ready');
      return;
    }

    const targetId = await resolveActiveSessionId();
    if (!targetId) return;

    setAnimateBlueprintWiring(true);
    setStage('building_preview');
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
      setErrorBanner(err instanceof Error ? err.message : 'Preview generation failed');
      setStage('scoping');
    } finally {
      setBuildingPreview(false);
    }
  };

  const handleEnterMainSystem = useCallback((featureLabel: string) => {
    setTriggeredFeature(featureLabel);
    setModalInitialStep('ownership_setup');
    setModalInitialExitView('none');
    setModalOpen(true);
  }, []);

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
          onSelectPreset={handleSelectPreset}
          onResumeSavedStep4={handleResumeSavedStep4}
          onDismissSavedStep4={handleDismissSavedStep4}
        />
      )}

      {stage === 'scoping' && session && (
        <ScopingArchitectChat
          session={session}
          config={config}
          messages={messages}
          sending={sendingMessage}
          onSendMessage={handleSendMessage}
          onGeneratePreview={() => void runPreviewGeneration(false)}
          onBackToPresets={() => {
            activeFlowTokenRef.current += 1;
            pendingSessionPromiseRef.current = null;
            saveCurrentSessionId(null);
            setSession(null);
            setMessages([]);
            setStage('entry');
          }}
        />
      )}

      {(stage === 'building_preview' || stage === 'preview_ready') && session && (
        <BuildTheatreAndPreview
          session={session}
          isBuilding={buildingPreview}
          animateWiring={animateBlueprintWiring}
          onEnterMainSystem={handleEnterMainSystem}
          onBackToChat={() => setStage('scoping')}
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
          onClose={() => {
            writeActiveModalSnapshot(null);
            setModalOpen(false);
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
