import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import type {
  BriefStep,
  GuidedBriefDraft,
  ProjectSessionDTO,
  ProjectType,
  PublicPlatformConfig,
} from '../types';
import { EngineeringMotionMark } from './BlueprintWireframeIcons';
import { triggerHaptic } from '../lib/haptics';
import { recordTelemetryEvent } from '../lib/telemetry';

interface BriefOption {
  value: string;
  sub: string;
  track?: 'new_build' | 'audit_nda';
  isExistingProject?: boolean;
}

export interface StructuredBriefPayload {
  intent: string;
  ideaText: string;
  paymentOrGoal: string;
  brandName?: string;
  pickNameForMe?: boolean;
  scopingTrack: 'standard' | 'audit_nda';
}

const STEP_1_INTENT_OPTIONS: BriefOption[] = [
  {
    value: 'Build something new',
    sub: 'New business, store, or app idea',
    track: 'new_build',
    isExistingProject: false,
  },
  {
    value: 'Rebuild an old site or app',
    sub: 'Need a fresh modern version',
    track: 'new_build',
    isExistingProject: false,
  },
  {
    value: 'Fix or upgrade an existing one',
    sub: 'Already built — bugs, features, or takeover',
    track: 'audit_nda',
    isExistingProject: true,
  },
];

const STEP_3_PAYMENT_OPTIONS: BriefOption[] = [
  { value: 'Pay online (Card / Transfer)', sub: 'Customers pay directly inside it' },
  { value: 'Bank transfer or Pay on delivery', sub: 'Manual transfer or cash on delivery' },
  { value: 'Free / No payment needed', sub: 'No payments inside right now' },
  { value: 'Member accounts or Access PINs', sub: 'Logins, school PINs, or private access' },
];

const STEP_3_AUDIT_HELP_OPTIONS: BriefOption[] = [
  { value: "Fix bugs & finish what's left", sub: 'Partially built or broken right now' },
  { value: 'Add new features or upgrades', sub: 'Working now, needs expansion' },
  { value: 'Take over & maintain it', sub: 'Need a reliable engineering team' },
];

const BRIEF_TRANSITION_MS = 1250;

const NON_ANSWER_RE =
  /^(?:for business|my business|a business|business|for my business|company|my company|idk|i don'?t know|dont know|let me think|i'?m thinking|im thinking|thinking|test|testing|ok|okay|hi|hello|hey|none|nothing|wait|hold on|hmm+|uh+|um+)$/i;

const AUTO_AUDIT_RE =
  /\b(already\s+built|(?:80|85|90|95)%|fix\s+(?:the\s+)?bugs?|need\s+(?:an?\s+)?nda|confidential\s+document|confidentiality\s+agreement|take\s?over)\b/i;

function getTypeShortLabel(projectType: ProjectType): string {
  if (projectType === 'mobile_app') return 'MOBILE APP';
  if (projectType === 'website') return 'WEBSITE';
  return 'WEB + APP';
}

function getTypeDisplayLabel(projectType: ProjectType): string {
  if (projectType === 'mobile_app') return 'Mobile App';
  if (projectType === 'website') return 'Website';
  return 'Website & Mobile App';
}

function getProductLabel(projectType: ProjectType): string {
  if (projectType === 'mobile_app') return 'mobile app';
  if (projectType === 'website') return 'website';
  return 'website and app';
}

function getStep2Placeholder(projectType: ProjectType, isAudit: boolean, isExisting: boolean): string {
  if (isAudit && isExisting) {
    return 'e.g. App is 80% built, fix bugs and add new features...';
  }
  if (isAudit) {
    return 'e.g. Social platform, fintech tool, or logistics system...';
  }
  if (projectType === 'website') {
    return "e.g. Online store for men's shoes in Lagos, online courses, VTU site, or school portal...";
  }
  if (projectType === 'mobile_app') {
    return 'e.g. Roommate finder for students, delivery tracking app, or offline school CBT...';
  }
  return 'e.g. Ordering app for customers plus a website to manage deliveries...';
}

interface ScopingArchitectChatProps {
  session: ProjectSessionDTO;
  config: PublicPlatformConfig;
  sending: boolean;
  returnedFromBlueprint?: boolean;
  failedDraft?: { text: string; nonce: number } | null;
  onConsumeFailedDraft?: () => void;
  briefDraft: GuidedBriefDraft;
  onBriefDraftChange: (next: GuidedBriefDraft) => void;
  registerBackHandler?: (handler: (() => boolean) | null) => void;
  onCompleteBrief: (payload: StructuredBriefPayload) => Promise<void> | void;
  onSendMessage: (text: string) => Promise<void> | void;
  onUpdateBlueprint?: (changeNote: string) => Promise<void> | void;
  onGeneratePreview: () => void;
  onBackToPresets: () => void;
}

export function ScopingArchitectChat({
  session,
  config,
  sending,
  returnedFromBlueprint = false,
  failedDraft = null,
  onConsumeFailedDraft,
  briefDraft,
  onBriefDraftChange,
  registerBackHandler,
  onCompleteBrief,
  onSendMessage,
  onUpdateBlueprint,
  onGeneratePreview,
  onBackToPresets,
}: ScopingArchitectChatProps) {
  const [ideaInput, setIdeaInput] = useState(briefDraft.ideaText || '');
  const [brandInput, setBrandInput] = useState(briefDraft.brandName || '');
  const [tweakInput, setTweakInput] = useState('');
  const [validationError, setValidationError] = useState('');
  const [tweakSaved, setTweakSaved] = useState(false);
  const [transition, setTransition] = useState<{ title: string; echo: string } | null>(null);

  const timerRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const isAuditTrack =
    briefDraft.scopingTrack === 'audit_nda' || session.extractedSpec.scopingTrack === 'audit_nda';
  const isExisting = Boolean(briefDraft.isExistingProject);
  const canLiveUpdateBlueprint = Boolean(
    !isAuditTrack &&
      session.hasPreview &&
      config.aiUpdatesAvailable !== false &&
      session.previewGenerationCount < 2
  );
  const showPostPreviewTweak = Boolean(returnedFromBlueprint && session.hasPreview);

  const clearTransitionTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTransitionTimer();
    };
  }, []);

  useEffect(() => {
    if (!session.id || session.id.startsWith('pending_')) return;
    recordTelemetryEvent(session.id, 'viewed_scoping_chat', 'navigation', 'scoping', {
      projectType: session.projectType,
      hasPreview: session.hasPreview,
      briefStep: briefDraft.step,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id]);

  // Restore failed tweak/note text if a request fails
  useEffect(() => {
    if (!failedDraft) return;
    const t = window.setTimeout(() => {
      setTweakInput(failedDraft.text);
      onConsumeFailedDraft?.();
    }, 0);
    return () => window.clearTimeout(t);
  }, [failedDraft, onConsumeFailedDraft]);

  // Auto-grow textarea smoothly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(102, Math.min(el.scrollHeight, 210))}px`;
  }, [ideaInput, tweakInput, briefDraft.step]);

  // Register Back handler for both UI Back and Android hardware Back
  useEffect(() => {
    if (!registerBackHandler) return;
    const handleStepBack = (): boolean => {
      if (showPostPreviewTweak) {
        onGeneratePreview();
        return true;
      }
      if (timerRef.current !== null || transition) {
        clearTransitionTimer();
        setTransition(null);
        return true;
      }
      const sid = session.id && !session.id.startsWith('pending_') ? session.id : null;
      if (briefDraft.step > 1) {
        const toStep = (briefDraft.step - 1) as BriefStep;
        recordTelemetryEvent(sid, 'pressed_brief_back', 'navigation', 'scoping', {
          fromStep: briefDraft.step,
          toStep,
        });
        setValidationError('');
        onBriefDraftChange({ ...briefDraft, step: toStep });
        return true;
      }
      return false;
    };
    registerBackHandler(handleStepBack);
    return () => registerBackHandler(null);
  }, [
    registerBackHandler,
    showPostPreviewTweak,
    onGeneratePreview,
    transition,
    briefDraft,
    onBriefDraftChange,
    session.id,
  ]);

  const progressPercent = showPostPreviewTweak
    ? 100
    : briefDraft.step === 1
    ? 25
    : briefDraft.step === 2
    ? 50
    : briefDraft.step === 3
    ? 75
    : 90;

  const projectDisplayName =
    brandInput.trim() ||
    session.extractedSpec.businessName?.trim() ||
    getTypeDisplayLabel(session.projectType);

  const runBriefTransition = (title: string, echo: string, nextAction: () => void) => {
    if (timerRef.current !== null || transition || sending) return;
    setTransition({ title, echo });
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setTransition(null);
      nextAction();
    }, BRIEF_TRANSITION_MS);
  };

  const handleStep1Pick = (option: BriefOption) => {
    triggerHaptic('medium');
    const nextTrack = option.track || 'new_build';
    const nextExisting = Boolean(option.isExistingProject);
    const sid = session.id && !session.id.startsWith('pending_') ? session.id : null;
    recordTelemetryEvent(sid, 'brief_step1_selected', 'funnel', 'scoping', {
      value: option.value,
      track: nextTrack,
    });
    setValidationError('');
    runBriefTransition(
      nextTrack === 'audit_nda' ? 'Preparing confidential review...' : 'Setting up your brief...',
      option.value,
      () => {
        onBriefDraftChange({
          ...briefDraft,
          intent: option.value,
          scopingTrack: nextTrack,
          isExistingProject: nextExisting,
          paymentOrGoal: nextExisting === isExisting ? briefDraft.paymentOrGoal : '',
          step: 2,
        });
      }
    );
  };

  const handleToggleQuietNda = () => {
    if (sending || transition || isExisting) return;
    triggerHaptic('light');
    const nextTrack = isAuditTrack ? 'new_build' : 'audit_nda';
    const sid = session.id && !session.id.startsWith('pending_') ? session.id : null;
    recordTelemetryEvent(sid, 'toggled_nda_first', 'funnel', 'scoping', {
      enabled: nextTrack === 'audit_nda',
    });
    setValidationError('');
    onBriefDraftChange({
      ...briefDraft,
      scopingTrack: nextTrack,
      ideaText: ideaInput,
    });
  };

  const handleStep2Submit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (sending || transition) return;
    const cleaned = ideaInput.trim();
    if (cleaned.length < 3 || NON_ANSWER_RE.test(cleaned)) {
      setValidationError(
        isAuditTrack
          ? "Add a few high-level words so we can prepare your confidential review — e.g. 'app is 80% built, fix bugs'."
          : "Add a few real words so your preview matches you — e.g. 'men's shoes in Lagos' or 'online courses'."
      );
      return;
    }

    triggerHaptic('medium');
    setValidationError('');
    const autoSwitchedToAudit = AUTO_AUDIT_RE.test(cleaned);
    const effectiveTrack = isAuditTrack || autoSwitchedToAudit ? 'audit_nda' : 'new_build';
    const sid = session.id && !session.id.startsWith('pending_') ? session.id : null;
    recordTelemetryEvent(sid, 'brief_step2_submitted', 'funnel', 'scoping', {
      length: cleaned.length,
      track: effectiveTrack,
      autoSwitchedToAudit,
    });

    const nextDraft: GuidedBriefDraft = {
      ...briefDraft,
      ideaText: cleaned,
      scopingTrack: effectiveTrack,
    };

    // Confidential NEW-idea sub-case: picked Build New / Rebuild on Step 1, then switched on NDA on Step 2.
    // Skip existing-app "Fix bugs / Take over" Step 3 and submit straight to 1-call executive summary!
    if (effectiveTrack === 'audit_nda' && !nextDraft.isExistingProject) {
      onBriefDraftChange(nextDraft);
      void onCompleteBrief({
        intent: nextDraft.intent || 'Build something new',
        ideaText: cleaned,
        paymentOrGoal: 'Confidential New Project (NDA)',
        scopingTrack: 'audit_nda',
      });
      return;
    }

    runBriefTransition(
      effectiveTrack === 'audit_nda'
        ? 'Reviewing your project details...'
        : 'Analyzing your details...',
      cleaned,
      () => {
        onBriefDraftChange({ ...nextDraft, step: 3 });
      }
    );
  };

  const handleStep3Pick = (option: BriefOption) => {
    if (sending || transition) return;
    triggerHaptic('medium');
    const sid = session.id && !session.id.startsWith('pending_') ? session.id : null;
    recordTelemetryEvent(sid, 'brief_step3_selected', 'funnel', 'scoping', {
      value: option.value,
      track: isAuditTrack ? 'audit_nda' : 'new_build',
    });

    const updatedDraft: GuidedBriefDraft = {
      ...briefDraft,
      paymentOrGoal: option.value,
    };

    if (isAuditTrack) {
      onBriefDraftChange(updatedDraft);
      void onCompleteBrief({
        intent: updatedDraft.intent || 'Fix or upgrade an existing one',
        ideaText: updatedDraft.ideaText || ideaInput.trim(),
        paymentOrGoal: option.value,
        scopingTrack: 'audit_nda',
      });
      return;
    }

    runBriefTransition(
      'Configuring payment & access logic...',
      option.value,
      () => {
        onBriefDraftChange({ ...updatedDraft, step: 4 });
      }
    );
  };

  const handleStep4Submit = (pickNameForMe: boolean, e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (sending || transition) return;
    const cleanedBrand = pickNameForMe ? '' : brandInput.trim();
    if (!pickNameForMe && cleanedBrand.length < 2) {
      setValidationError('Enter a short project name, or tap "I don\'t have a name yet" below.');
      return;
    }
    triggerHaptic('heavy');
    setValidationError('');
    const sid = session.id && !session.id.startsWith('pending_') ? session.id : null;
    recordTelemetryEvent(sid, 'brief_step4_submitted', 'funnel', 'scoping', {
      pickNameForMe,
      brandLength: cleanedBrand.length,
    });
    onBriefDraftChange({ ...briefDraft, brandName: cleanedBrand });
    void onCompleteBrief({
      intent: briefDraft.intent || 'Build something new',
      ideaText: briefDraft.ideaText || ideaInput.trim(),
      paymentOrGoal: briefDraft.paymentOrGoal,
      brandName: cleanedBrand,
      pickNameForMe,
      scopingTrack: 'standard',
    });
  };

  const handleTweakSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = tweakInput.trim();
    if (!cleaned || sending) return;
    triggerHaptic('medium');
    setTweakInput('');
    if (canLiveUpdateBlueprint && onUpdateBlueprint) {
      void onUpdateBlueprint(cleaned);
      return;
    }
    setTweakSaved(true);
    void onSendMessage(cleaned);
  };

  const bannerKicker = showPostPreviewTweak
    ? isAuditTrack
      ? 'NOTE FOR SENIOR ENGINEER'
      : canLiveUpdateBlueprint
      ? 'UPDATE PREVIEW'
      : 'NOTE FOR SENIOR ENGINEER'
    : transition
    ? isAuditTrack
      ? 'PREPARING REVIEW'
      : 'UPDATING BRIEF'
    : isAuditTrack
    ? 'CONFIDENTIAL REVIEW · NDA'
    : 'FREE LIVE PREVIEW';

  const step2Cue = isAuditTrack
    ? isExisting
      ? 'Step 2 of 3 · NDA protected'
      : 'Step 2 of 2 · NDA protected'
    : 'Step 2 of 4 · Free live preview';

  const step2Heading =
    isAuditTrack && isExisting
      ? 'What needs fixing, finishing, or adding?'
      : 'Tell us what you want to build';

  const step2Helper = isAuditTrack
    ? 'High-level details are fine — written confidentiality agreement (NDA) comes before private code or details.'
    : "Plain words are fine — we'll build your live preview from this.";

  const hasIdeaInput = ideaInput.trim().length > 0;
  const hasBrandInput = brandInput.trim().length >= 2;
  const hasTweakInput = tweakInput.trim().length > 0;

  return (
    <main className="brief-screen anim-stage-enter">
      {/* Floating Pill Header */}
      <header className="brief-topbar-pill">
        <div className="brief-header-left">
          <button
            type="button"
            className="brief-back-btn"
            aria-label="Back"
            onClick={onBackToPresets}
          >
            <ArrowLeft size={16} strokeWidth={2.4} />
          </button>

          <img
            src="/aliax-logo.svg"
            alt="Aliax logo"
            width={26}
            height={26}
            className="brief-logo-img"
          />
          <span className="brief-wordmark">aliax</span>
        </div>

        <span className="brief-type-pill">
          <span className="entry-status-dot" />
          <span>{getTypeShortLabel(session.projectType)}</span>
        </span>
      </header>

      {/* Main Centered Executive Brief Card */}
      <section className="brief-stage-wrap">
        <div className="brief-card">
          <div className="brief-card-banner">
            <div className="brief-banner-left">
              <span className="brief-banner-kicker">{bannerKicker}</span>
              <div className="brief-banner-title">{projectDisplayName}</div>
            </div>
            <span className="brief-progress-badge">{progressPercent}%</span>
          </div>

          <div
            className="brief-progress-track"
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Project brief completion"
          >
            <div className="brief-progress-fill" style={{ width: `${progressPercent}%` }} />
          </div>

          <div className="brief-card-body">
            {sending || transition ? (
              <div
                key="transition-state"
                className="brief-reviewing-panel brief-card-enter"
                role="status"
                aria-live="polite"
              >
                <div className="brief-reviewing-head">
                  <EngineeringMotionMark />
                  <div className="brief-reviewing-copy">
                    <div className="brief-reviewing-kicker">ALIAX ENGINEERING DESK</div>
                    <div className="brief-reviewing-title anim-step-panel">
                      {transition
                        ? transition.title
                        : isAuditTrack
                        ? 'Preparing confidential file...'
                        : 'Saving your brief...'}
                    </div>
                  </div>
                </div>

                {transition?.echo && (
                  <div className="brief-echo-box">
                    <span className="brief-echo-label">CAPTURED NOTE</span>
                    <p className="brief-echo-text">&ldquo;{transition.echo}&rdquo;</p>
                  </div>
                )}

                <div className="brief-spec-draft" aria-hidden="true">
                  <div className="brief-spec-draft-head">
                    <span className="brief-spec-pulse-dot" />
                    <span className="brief-spec-draft-label">PROJECT SPEC · STRUCTURING</span>
                    <span
                      style={{
                        marginLeft: 'auto',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '11px',
                        fontWeight: 700,
                        color: '#065f46',
                      }}
                    >
                      Preparing...
                    </span>
                  </div>
                  <div
                    style={{
                      height: '5px',
                      width: '100%',
                      borderRadius: '999px',
                      background: 'rgba(13, 138, 82, 0.14)',
                      overflow: 'hidden',
                    }}
                  >
                    <div className="brief-indeterminate-bar" />
                  </div>
                  <div className="brief-shimmer-lines">
                    <div className="brief-shimmer-bar brief-spec-shimmer" style={{ width: '90%' }} />
                    <div className="brief-shimmer-bar brief-spec-shimmer" style={{ width: '72%', animationDelay: '0.16s' }} />
                    <div className="brief-shimmer-bar brief-spec-shimmer" style={{ width: '54%', animationDelay: '0.32s' }} />
                  </div>
                </div>
              </div>
            ) : showPostPreviewTweak ? (
              <form
                key="post-preview-tweak"
                className="brief-form brief-card-enter"
                onSubmit={handleTweakSubmit}
              >
                <div className="brief-question-block">
                  <h1 className="brief-question-title">
                    {isAuditTrack
                      ? 'Add a note for your Senior Engineer'
                      : canLiveUpdateBlueprint
                      ? 'Want to tweak colors or add a feature?'
                      : 'Add a note for your Senior Engineer'}
                  </h1>
                  <p className="brief-question-helper brief-stagger-1">
                    {isAuditTrack
                      ? 'Write any extra note or question below. Your Senior Engineer will include it in your confidential technical review.'
                      : canLiveUpdateBlueprint
                      ? 'Write any color, section, or feature change below and we will update your preview.'
                      : 'Write any extra detail below. Your Senior Engineer will include it in your build.'}
                  </p>
                </div>

                {tweakSaved && (
                  <div className="brief-noted-box">
                    <CheckCircle2 size={16} strokeWidth={2.4} className="brief-noted-icon" />
                    <p className="brief-noted-text">
                      Saved — your Senior Engineer will review this note alongside your project file.
                    </p>
                  </div>
                )}

                <div className={`brief-composer-frame brief-stagger-2 ${hasTweakInput ? 'has-value' : ''}`}>
                  <div className="brief-composer-header">
                    <span className="brief-composer-label">
                      {isAuditTrack ? 'PROJECT NOTE' : 'YOUR CHANGE'}
                    </span>
                    <span className={`brief-composer-status ${hasTweakInput ? 'is-active' : ''}`}>
                      <span className="brief-composer-dot" />
                      <span>{hasTweakInput ? 'Ready' : 'Plain words'}</span>
                    </span>
                  </div>
                  <textarea
                    ref={textareaRef}
                    id="chat-message-input"
                    className="brief-textarea"
                    rows={3}
                    placeholder={
                      isAuditTrack
                        ? 'e.g. Built with Flutter & Firebase, main priority is login bug fixes...'
                        : 'e.g. Change color to deep blue and add a delivery tracker...'
                    }
                    value={tweakInput}
                    disabled={sending}
                    onChange={(e) => setTweakInput(e.target.value)}
                  />
                </div>

                <div className="brief-actions-col brief-stagger-3">
                  <button
                    id="chat-send-btn"
                    type="submit"
                    className={`brief-submit-btn ${hasTweakInput ? 'is-ready anim-sheen' : ''}`}
                    disabled={sending || !hasTweakInput}
                  >
                    <span>
                      {isAuditTrack
                        ? 'Save Note for Senior Engineer'
                        : canLiveUpdateBlueprint
                        ? 'Update Free Preview'
                        : 'Save Note for Senior Engineer'}
                    </span>
                    <ArrowRight size={18} strokeWidth={2.4} />
                  </button>

                  <button
                    type="button"
                    className="brief-secondary-link"
                    onClick={onGeneratePreview}
                  >
                    {isAuditTrack ? 'Return to Project File' : 'Return to Preview'}
                  </button>
                </div>
              </form>
            ) : briefDraft.step === 1 ? (
              <div key="brief-step-1" className="brief-form brief-card-enter">
                <div className="brief-question-block">
                  <h1 className="brief-question-title">What are you looking to do?</h1>
                  <p className="brief-expectation-line">Step 1 of 4 &middot; Free live preview</p>
                </div>

                <div className="brief-choices-stack brief-stagger-1" role="group">
                  {STEP_1_INTENT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className="brief-choice-card"
                      onClick={() => handleStep1Pick(opt)}
                    >
                      <span className="brief-choice-left">
                        <span className="brief-choice-radio" aria-hidden="true" />
                        <span className="brief-choice-copy">
                          <span className="brief-choice-text">{opt.value}</span>
                          <span className="brief-choice-sub">{opt.sub}</span>
                        </span>
                      </span>
                      <span className="brief-choice-arrow-pill" aria-hidden="true">
                        <ArrowRight size={14} strokeWidth={2.5} />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : briefDraft.step === 2 ? (
              <form
                key="brief-step-2"
                className="brief-form brief-card-enter"
                onSubmit={handleStep2Submit}
              >
                <div className="brief-question-block">
                  <h1 className="brief-question-title">{step2Heading}</h1>
                  <p className="brief-question-helper brief-stagger-1">{step2Helper}</p>
                  <p className="brief-expectation-line brief-stagger-1">{step2Cue}</p>
                </div>

                <div className={`brief-composer-frame brief-stagger-2 ${hasIdeaInput ? 'has-value' : ''}`}>
                  <div className="brief-composer-header">
                    <span className="brief-composer-label">
                      {isAuditTrack ? 'PROJECT DETAILS' : 'YOUR IDEA'}
                    </span>
                    <span className={`brief-composer-status ${hasIdeaInput ? 'is-active' : ''}`}>
                      <span className="brief-composer-dot" />
                      <span>{hasIdeaInput ? 'Ready' : 'Plain words'}</span>
                    </span>
                  </div>
                  <label htmlFor="brief-idea-input" className="sr-only">
                    {step2Heading}
                  </label>
                  <textarea
                    ref={textareaRef}
                    id="brief-idea-input"
                    className="brief-textarea"
                    rows={3}
                    placeholder={getStep2Placeholder(session.projectType, isAuditTrack, isExisting)}
                    value={ideaInput}
                    disabled={sending}
                    onChange={(e) => {
                      setIdeaInput(e.target.value);
                      if (validationError) setValidationError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        handleStep2Submit();
                      }
                    }}
                  />
                </div>

                {validationError && (
                  <p className="brief-inline-error" role="alert">
                    {validationError}
                  </p>
                )}

                <div className="brief-actions-col brief-stagger-3">
                  <button
                    id="brief-step2-continue-btn"
                    type="submit"
                    className={`brief-submit-btn ${hasIdeaInput ? 'is-ready anim-sheen' : ''}`}
                    disabled={sending}
                  >
                    <span>
                      {isAuditTrack && !isExisting ? 'Prepare Confidential File' : 'Continue'}
                    </span>
                    <ArrowRight size={18} strokeWidth={2.4} />
                  </button>

                  {!isExisting && (
                    <button
                      id="brief-nda-quiet-toggle"
                      type="button"
                      className={`brief-nda-quiet-link ${isAuditTrack ? 'is-active' : ''}`}
                      onClick={handleToggleQuietNda}
                    >
                      {isAuditTrack ? (
                        <>
                          <ShieldCheck size={13} strokeWidth={2.4} />
                          <span>
                            NDA mode active ·{' '}
                            <span className="brief-nda-quiet-action">
                              Switch back to standard free preview
                            </span>
                          </span>
                        </>
                      ) : (
                        <>
                          <Lock size={12} strokeWidth={2.4} />
                          <span>
                            Private ·{' '}
                            <span className="brief-nda-quiet-action">
                              Need a written confidentiality agreement (NDA) first?
                            </span>
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </form>
            ) : briefDraft.step === 3 ? (
              <div key="brief-step-3" className="brief-form brief-card-enter">
                <div className="brief-question-block">
                  <h1 className="brief-question-title">
                    {isAuditTrack
                      ? 'What do you need help with most?'
                      : `Will people pay on this ${getProductLabel(session.projectType)}?`}
                  </h1>
                  <p className="brief-expectation-line">
                    {isAuditTrack
                      ? 'Step 3 of 3 · NDA protected'
                      : 'Step 3 of 4 · Free live preview'}
                  </p>
                </div>

                <div className="brief-choices-stack brief-stagger-1" role="group">
                  {(isAuditTrack ? STEP_3_AUDIT_HELP_OPTIONS : STEP_3_PAYMENT_OPTIONS).map(
                    (opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className="brief-choice-card"
                        onClick={() => handleStep3Pick(opt)}
                      >
                        <span className="brief-choice-left">
                          <span className="brief-choice-radio" aria-hidden="true" />
                          <span className="brief-choice-copy">
                            <span className="brief-choice-text">{opt.value}</span>
                            <span className="brief-choice-sub">{opt.sub}</span>
                          </span>
                        </span>
                        <span className="brief-choice-arrow-pill" aria-hidden="true">
                          <ArrowRight size={14} strokeWidth={2.5} />
                        </span>
                      </button>
                    )
                  )}
                </div>
              </div>
            ) : (
              <form
                key="brief-step-4"
                className="brief-form brief-card-enter"
                onSubmit={(e) => handleStep4Submit(false, e)}
              >
                <div className="brief-question-block">
                  <h1 className="brief-question-title">What name should appear on your preview?</h1>
                  <p className="brief-expectation-line">Final step &middot; Free live preview next</p>
                </div>

                <div className={`brief-composer-frame brief-stagger-2 ${hasBrandInput ? 'has-value' : ''}`}>
                  <div className="brief-composer-header">
                    <span className="brief-composer-label">
                      {session.projectType === 'mobile_app'
                        ? 'NAME ON YOUR APP'
                        : session.projectType === 'website'
                        ? 'NAME ON YOUR WEBSITE'
                        : 'NAME ON YOUR APP & SITE'}
                    </span>
                    <span className={`brief-composer-status ${hasBrandInput ? 'is-active' : ''}`}>
                      <span className="brief-composer-dot" />
                      <span>{hasBrandInput ? 'Ready' : 'Short name'}</span>
                    </span>
                  </div>
                  <label htmlFor="brief-brand-input" className="sr-only">
                    What name should appear on your preview?
                  </label>
                  <input
                    ref={nameInputRef}
                    id="brief-brand-input"
                    type="text"
                    className="brief-single-input"
                    placeholder="e.g. Learn and Earn, Stride Lagos..."
                    value={brandInput}
                    disabled={sending}
                    autoComplete="organization"
                    onChange={(e) => {
                      setBrandInput(e.target.value);
                      if (validationError) setValidationError('');
                    }}
                  />
                </div>

                {validationError && (
                  <p className="brief-inline-error" role="alert">
                    {validationError}
                  </p>
                )}

                <div className="brief-actions-col brief-stagger-3">
                  <button
                    id="brief-build-preview-btn"
                    type="submit"
                    className={`brief-submit-btn ${hasBrandInput ? 'is-ready anim-sheen' : ''}`}
                    disabled={sending}
                  >
                    <span>Build My Free Preview</span>
                    <ArrowRight size={18} strokeWidth={2.4} />
                  </button>

                  <div className="brief-or-divider" aria-hidden="true">
                    <span>OR</span>
                  </div>

                  <button
                    id="brief-pick-name-btn"
                    type="button"
                    className="brief-choice-card is-secondary"
                    disabled={sending}
                    onClick={() => handleStep4Submit(true)}
                  >
                    <span className="brief-choice-left">
                      <span className="brief-choice-radio" aria-hidden="true" />
                      <span className="brief-choice-copy">
                        <span className="brief-choice-text">
                          I don&apos;t have a name yet — pick one for me
                        </span>
                        <span className="brief-choice-sub">
                          We&apos;ll invent a working name you can change anytime
                        </span>
                      </span>
                    </span>
                    <span className="brief-choice-arrow-pill" aria-hidden="true">
                      <ArrowRight size={14} strokeWidth={2.5} />
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      <footer className="brief-footer-note">
        <Lock size={11} strokeWidth={2.4} />
        <span>
          Private brief · {config.companyName} (CAC {config.cacNumber}) · Free to preview
        </span>
      </footer>
    </main>
  );
}
