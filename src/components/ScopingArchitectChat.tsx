import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Lock,
  PencilLine,
} from 'lucide-react';
import type {
  ProjectSessionDTO,
  ProjectType,
  PublicPlatformConfig,
  ScopingMessageDTO,
  WarmupAnswers,
} from '../types';
import { EngineeringMotionMark } from './BlueprintWireframeIcons';
import { triggerHaptic } from '../lib/haptics';
import { recordTelemetryEvent } from '../lib/telemetry';

interface WarmupOption {
  value: string;
  sub: string;
}

const WARMUP_STEP_1_STAGE_OPTIONS: WarmupOption[] = [
  { value: 'Starting from scratch', sub: 'New idea, business, or brand' },
  { value: 'Replacing an old site or app', sub: 'Want a fresh, better version' },
  {
    value: 'Fixing or upgrading an existing one',
    sub: 'Already built — bug fixes, new features, or takeover',
  },
];

const AUDIT_STAGE_VALUE = 'Fixing or upgrading an existing one';

const WARMUP_STEP_2_TRACK_A_OPTIONS: WarmupOption[] = [
  { value: 'Customers or Clients', sub: 'Buying products, food, or paid services' },
  { value: 'Students, Members, or Staff', sub: 'School, church, estate, or team' },
  { value: 'Public Users or Community', sub: 'New app platform, directory, or portfolio' },
];

const WARMUP_STEP_2_TRACK_B_OPTIONS: WarmupOption[] = [
  { value: "Fix bugs & finish what's left", sub: 'Partially built or broken right now' },
  { value: 'Add new features or upgrades', sub: 'Working now, needs expansion' },
  { value: 'Take over & maintain it', sub: 'Need a reliable engineering team' },
];

const WARMUP_STEP_3_TRACK_A_OPTIONS: WarmupOption[] = [
  { value: 'Sell or Take Orders', sub: 'Products, food, delivery' },
  { value: 'Book Services or View Info', sub: 'Company site, appointments, portfolio' },
  { value: 'Log In, Learn, or Track', sub: 'School CBT, members, chat, accounts' },
  { value: 'Something Else', sub: "I'll explain in my own words" },
];

const WARMUP_STEP_3_TRACK_B_OPTIONS: WarmupOption[] = [
  { value: 'Yes, I have the source code', sub: 'GitHub, ZIP, or developer files' },
  { value: 'Live site or app only', sub: 'Admin login, no code files yet' },
  { value: 'Private — need NDA first', sub: 'Will share after written agreement' },
];

const WARMUP_TRANSITION_MS = 1900;

function getWarmupTailoredPrompt(
  goal: string,
  forWho: string,
  projectType: ProjectType,
  isAuditTrack: boolean
): {
  heading: string;
  placeholder: string;
} {
  if (isAuditTrack) {
    return {
      heading: 'Briefly describe what needs attention.',
      placeholder: 'e.g. App is 80% built, need bug fixes and new features...',
    };
  }
  if (goal === 'Sell or Take Orders') {
    return {
      heading: 'What are you selling?',
      placeholder: "e.g. Men's shoes and kaftans in Lagos...",
    };
  }
  if (goal === 'Book Services or View Info') {
    return {
      heading: 'What does it offer or showcase?',
      placeholder: 'e.g. Interior design projects and consultations in Abuja...',
    };
  }
  if (goal === 'Log In, Learn, or Track') {
    const placeholder =
      forWho === 'Students, Members, or Staff'
        ? 'e.g. Offline WAEC/NECO CBT tests or parent portal...'
        : forWho === 'Customers or Clients'
        ? 'e.g. Customer accounts, order tracking, or client portal...'
        : forWho === 'Public Users or Community'
        ? 'e.g. Member logins, community chat, or live tracking...'
        : 'e.g. Member accounts, tracking dashboard, or private portal...';
    return {
      heading: 'What should people do inside it?',
      placeholder,
    };
  }
  if (goal === 'Something Else') {
    return {
      heading: 'Explain the idea in plain words.',
      placeholder: 'e.g. Students find roommates and split hostel rent...',
    };
  }
  return {
    heading: getUniversalOpeningQuestion(projectType),
    placeholder: getContextualPlaceholder(projectType, '', true, false),
  };
}

interface ScopingArchitectChatProps {
  session: ProjectSessionDTO;
  config: PublicPlatformConfig;
  messages: ScopingMessageDTO[];
  sending: boolean;
  returnedFromBlueprint?: boolean;
  failedDraft?: { text: string; nonce: number } | null;
  onConsumeFailedDraft?: () => void;
  warmup?: WarmupAnswers;
  onWarmupChange?: (next: WarmupAnswers) => void;
  registerBackHandler?: (handler: (() => boolean) | null) => void;
  onSendMessage: (text: string) => Promise<void> | void;
  onUpdateBlueprint?: (changeNote: string) => Promise<void> | void;
  onGeneratePreview: () => void;
  onBackToPresets: () => void;
}

const OPENING_PRESETS = new Set([
  'I want to build a Mobile App',
  'I want to build a Website',
  'I want Both (Website + Mobile App)',
]);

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

function getUniversalOpeningQuestion(projectType: ProjectType): string {
  if (projectType === 'mobile_app') {
    return 'What is this mobile app for?';
  }
  if (projectType === 'website') {
    return 'What is this website for?';
  }
  return 'What are you building?';
}

function getContextualPlaceholder(
  projectType: ProjectType,
  question: string,
  isTurnZero: boolean,
  isNameQuestion: boolean
): string {
  if (isTurnZero) {
    if (projectType === 'mobile_app') {
      return 'e.g. An app where students find roommates...';
    }
    if (projectType === 'website') {
      return 'e.g. A store to sell shoes in Lagos...';
    }
    return 'e.g. An app for customers plus a website to track orders...';
  }
  if (isNameQuestion) {
    if (projectType === 'mobile_app') return 'Type the name for your mobile app...';
    if (projectType === 'website') return 'Type the name for your website...';
    return 'Type the name for your website and app...';
  }
  const lower = question.toLowerCase();
  if (lower.includes('phone') || lower.includes('laptop') || lower.includes('device')) {
    return 'e.g. Mostly phones, plus a laptop for admin...';
  }
  if (lower.includes('pay') || lower.includes('transfer') || lower.includes('bank') || lower.includes('pin')) {
    return 'e.g. People can pay online or send a bank transfer...';
  }
  if (lower.includes('admin') || lower.includes('approve') || lower.includes('staff') || lower.includes('manage')) {
    return 'Explain briefly how you want users and admin to handle it...';
  }
  return 'Write it in your own plain words...';
}

/**
 * Smooth letter-by-letter typewriter reveal for each incoming question.
 */
function useTypewriterReveal(text: string, enabled: boolean): {
  displayed: string;
  isTyping: boolean;
} {
  const [charCount, setCharCount] = useState<number>(() => {
    if (!enabled) return text.length;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return text.length;
    }
    return 0;
  });

  useEffect(() => {
    if (!enabled) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      const doneTimer = window.setTimeout(() => setCharCount(text.length), 0);
      return () => window.clearTimeout(doneTimer);
    }

    let count = 0;
    const resetTimer = window.setTimeout(() => setCharCount(0), 0);
    const interval = window.setInterval(() => {
      count += 1;
      setCharCount(count);
      if (count >= text.length) {
        window.clearInterval(interval);
      }
    }, 18);

    return () => {
      window.clearTimeout(resetTimer);
      window.clearInterval(interval);
    };
  }, [text, enabled]);

  if (!enabled) {
    return { displayed: text, isTyping: false };
  }

  const clamped = Math.min(charCount, text.length);
  return {
    displayed: text.slice(0, clamped),
    isTyping: clamped < text.length,
  };
}

export function ScopingArchitectChat({
  session,
  config,
  messages,
  sending,
  returnedFromBlueprint = false,
  failedDraft = null,
  onConsumeFailedDraft,
  warmup,
  onWarmupChange,
  registerBackHandler,
  onSendMessage,
  onUpdateBlueprint,
  onGeneratePreview,
  onBackToPresets,
}: ScopingArchitectChatProps) {
  const [inputText, setInputText] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [showAddDetail, setShowAddDetail] = useState(Boolean(returnedFromBlueprint && session.hasPreview));
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [expertNoteSaved, setExpertNoteSaved] = useState(false);
  const [reviewPhase, setReviewPhase] = useState(0);
  const [warmupTransition, setWarmupTransition] = useState<{
    title: string;
    echo: string;
  } | null>(null);

  const warmupTimerRef = useRef<number | null>(null);
  const typingViewedLoggedRef = useRef<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const activeWarmup: WarmupAnswers = useMemo(
    () => warmup || { step: 'typing', forWho: '', stage: '', goal: '' },
    [warmup]
  );

  const clearWarmupTimer = () => {
    if (warmupTimerRef.current !== null) {
      window.clearTimeout(warmupTimerRef.current);
      warmupTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearWarmupTimer();
    };
  }, []);

  useEffect(() => {
    if (!session.id || session.id.startsWith('pending_')) return;
    recordTelemetryEvent(session.id, 'viewed_scoping_chat', 'navigation', 'scoping', {
      turnCount: session.turnCount,
      projectType: session.projectType,
      hasPreview: session.hasPreview,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id]);

  const isAuditWarmup =
    activeWarmup.track === 'audit_nda' || session.extractedSpec.scopingTrack === 'audit_nda';
  const ndaFirst = Boolean(activeWarmup.ndaFirst);

  const canLiveUpdateBlueprint = Boolean(
    !isAuditWarmup &&
      session.hasPreview &&
      config.aiUpdatesAvailable !== false &&
      session.previewGenerationCount < 2
  );

  // Reset custom-typing toggle whenever we move to a fresh turn
  useEffect(() => {
    const t = window.setTimeout(() => setShowCustomInput(false), 0);
    return () => window.clearTimeout(t);
  }, [session.turnCount]);

  // When returning from the Blueprint via Back button, open straight into the update composer
  useEffect(() => {
    if (returnedFromBlueprint && session.hasPreview) {
      const t = window.setTimeout(() => {
        setShowAddDetail(true);
        setExpertNoteSaved(false);
      }, 0);
      return () => window.clearTimeout(t);
    }
  }, [returnedFromBlueprint, session.hasPreview]);

  // Restore failed draft text into the input box for 1-tap retry on network error
  useEffect(() => {
    if (!failedDraft) return;
    const t = window.setTimeout(() => {
      setInputText(failedDraft.text);
      setShowCustomInput(true);
      onConsumeFailedDraft?.();
    }, 0);
    return () => window.clearTimeout(t);
  }, [failedDraft, onConsumeFailedDraft]);

  // Cycle reviewing copy smoothly while desk processes the answer (no fake percentage)
  useEffect(() => {
    if (!sending) return;
    const t0 = window.setTimeout(() => setReviewPhase(0), 0);
    const t1 = window.setTimeout(() => setReviewPhase(1), 900);
    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
    };
  }, [sending]);

  // Parse messages into past Q&A pairs and the current active prompt
  const { qaPairs, notedText, activeQuestion, quickChips, latestUserAnswer } = useMemo(() => {
    const filtered = messages.filter((m, idx) => {
      if (idx === 0 && m.role === 'user' && OPENING_PRESETS.has(m.content.trim())) {
        return false;
      }
      if (m.role === 'assistant' && m.content.trim().toLowerCase() === 'okay' && idx <= 2) {
        return false;
      }
      return true;
    });

    let trailingStart = filtered.length;
    while (trailingStart > 0 && filtered[trailingStart - 1]?.role === 'assistant') {
      trailingStart -= 1;
    }
    const activeAssistants = filtered.slice(trailingStart);
    const earlierMessages = filtered.slice(0, trailingStart);

    const pairs: Array<{ question: string; answer: string }> = [];
    let lastAssistantQuestion = getUniversalOpeningQuestion(session.projectType);
    for (const msg of earlierMessages) {
      if (msg.role === 'assistant') {
        const txt = msg.content.trim();
        if (txt && txt.toLowerCase() !== 'okay' && !/^i don'?t have a name yet$/i.test(txt)) {
          lastAssistantQuestion = txt;
        }
      } else if (msg.role === 'user') {
        const answerTxt = msg.content.trim();
        const safeQuestion =
          lastAssistantQuestion.toLowerCase() === answerTxt.toLowerCase()
            ? getUniversalOpeningQuestion(session.projectType)
            : lastAssistantQuestion;
        pairs.push({
          question: safeQuestion,
          answer: answerTxt,
        });
      }
    }

    const lastUser = [...filtered].reverse().find((m) => m.role === 'user')?.content.trim() || '';

    const isTurnZero = session.turnCount === 0 && pairs.length === 0;
    let note = '';
    let question = getUniversalOpeningQuestion(session.projectType);
    let chips: string[] = [];

    if (!isTurnZero && activeAssistants.length > 0) {
      if (activeAssistants.length >= 2) {
        note = activeAssistants
          .slice(0, -1)
          .map((m) => m.content.trim())
          .join(' ');
        question = activeAssistants[activeAssistants.length - 1].content.trim();
      } else {
        question = activeAssistants[0].content.trim();
      }
      chips = activeAssistants[activeAssistants.length - 1]?.suggestedReplies || [];
    } else if (!isTurnZero) {
      const lastAssistant = [...filtered].reverse().find((m) => m.role === 'assistant');
      if (lastAssistant) {
        question = lastAssistant.content.trim();
        chips = lastAssistant.suggestedReplies || [];
      }
    } else if (isTurnZero) {
      question = getUniversalOpeningQuestion(session.projectType);
    }

    return {
      qaPairs: pairs,
      notedText: note,
      activeQuestion: question,
      quickChips: chips,
      latestUserAnswer: lastUser,
    };
  }, [messages, session.projectType, session.turnCount]);

  // Auto-grow textarea smoothly with zero ugly resize handle
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const minH = session.turnCount === 0 && qaPairs.length === 0 ? 96 : 74;
    el.style.height = `${Math.max(minH, Math.min(el.scrollHeight, 200))}px`;
  }, [inputText, session.turnCount, qaPairs.length]);

  // True AI-driven progress: 20% -> 30% -> 40% during warm-up, 45% on typing box, then AI readiness, 100% when ready
  const isTurnZero = session.turnCount === 0 && qaPairs.length === 0;
  const isInWarmupFlow = isTurnZero && !session.hasPreview && !showAddDetail && activeWarmup.step !== 'typing';

  // Log viewed_scoping_typing_box once when Turn 0 typing screen becomes visible
  useEffect(() => {
    if (
      !isTurnZero ||
      session.hasPreview ||
      showAddDetail ||
      activeWarmup.step !== 'typing' ||
      warmupTransition
    ) {
      return;
    }
    const key = session.id || 'pending';
    if (typingViewedLoggedRef.current === key) return;
    typingViewedLoggedRef.current = key;
    recordTelemetryEvent(
      session.id && !session.id.startsWith('pending_') ? session.id : null,
      'viewed_scoping_typing_box',
      'navigation',
      'scoping',
      {
        projectType: session.projectType,
        goal: activeWarmup.goal || '',
      }
    );
  }, [
    isTurnZero,
    session.hasPreview,
    session.id,
    session.projectType,
    showAddDetail,
    activeWarmup.step,
    activeWarmup.goal,
    warmupTransition,
  ]);

  // Register warm-up step-back handler for BOTH UI Back and Android hardware Back (popstate)
  useEffect(() => {
    if (!registerBackHandler) return;
    const handleStepBack = (): boolean => {
      if (!isTurnZero || session.hasPreview || showAddDetail) {
        return false;
      }
      // If a loading transition timer is in flight, cancel it and keep the user on the current step
      if (warmupTimerRef.current !== null || warmupTransition) {
        clearWarmupTimer();
        setWarmupTransition(null);
        return true;
      }
      if (!onWarmupChange) return false;
      if (activeWarmup.step === 'typing') {
        onWarmupChange({
          ...activeWarmup,
          step: 3,
        });
        return true;
      }
      if (activeWarmup.step === 3) {
        onWarmupChange({ ...activeWarmup, step: 2 });
        return true;
      }
      if (activeWarmup.step === 2) {
        onWarmupChange({ ...activeWarmup, step: 1 });
        return true;
      }
      return false;
    };
    registerBackHandler(handleStepBack);
    return () => registerBackHandler(null);
  }, [
    registerBackHandler,
    isTurnZero,
    session.hasPreview,
    showAddDetail,
    activeWarmup,
    onWarmupChange,
    warmupTransition,
  ]);

  const progressPercent = useMemo(() => {
    if (session.isReadyForPreview) return 100;
    if (isTurnZero && !session.hasPreview && !showAddDetail) {
      if (activeWarmup.step === 1) return 20;
      if (activeWarmup.step === 2) return 30;
      if (activeWarmup.step === 3) return 40;
      return 45;
    }
    if (session.turnCount === 0) return 45;
    return Math.min(96, Math.max(25, Math.round(session.readinessPercent || 25)));
  }, [
    session.isReadyForPreview,
    session.turnCount,
    session.readinessPercent,
    session.hasPreview,
    isTurnZero,
    showAddDetail,
    activeWarmup.step,
  ]);

  const capturedCount = useMemo(() => {
    const pillars = session.extractedSpec.scopingPillars;
    const pillarCount = pillars
      ? [pillars.idea, pillars.actions, pillars.access, pillars.name].filter(Boolean).length
      : 0;
    const substantivePairs = qaPairs.filter((p) => {
      const norm = p.answer
        .toLowerCase()
        .replace(/['’]/g, ' ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return !/^(?:let me think|i m thinking|im thinking|ok i m thinking|okay i m thinking|i m still thinking|im still thinking|still thinking|thinking|hold on|wait|one sec|give me a minute|give me a moment|not sure|i don t know|idk|i dont know|i don t understand|i dont understand|no idea|hmm|uhh|nothing yet|ok|okay|yes|no|test|hello|hi|hey)$/.test(
        norm
      );
    }).length;
    return Math.max(pillarCount, substantivePairs);
  }, [qaPairs, session.extractedSpec.scopingPillars]);

  const showNdaToggle =
    isTurnZero &&
    !isInWarmupFlow &&
    !showAddDetail &&
    !isAuditWarmup &&
    Boolean(onWarmupChange);

  const handleToggleNdaFirst = () => {
    if (!onWarmupChange || sending) return;
    triggerHaptic('light');
    const next = !ndaFirst;
    const sid = session.id && !session.id.startsWith('pending_') ? session.id : null;
    recordTelemetryEvent(sid, 'toggled_nda_first', 'funnel', 'scoping', { enabled: next });
    onWarmupChange({ ...activeWarmup, ndaFirst: next });
  };

  const tailoredTurnZero = useMemo(
    () =>
      getWarmupTailoredPrompt(
        activeWarmup.goal,
        activeWarmup.forWho,
        session.projectType,
        isAuditWarmup
      ),
    [activeWarmup.goal, activeWarmup.forWho, session.projectType, isAuditWarmup]
  );

  const displayedHeadingSource = showAddDetail
    ? session.hasPreview
      ? isAuditWarmup
        ? 'Add a note for your Senior Engineer'
        : canLiveUpdateBlueprint
        ? 'What would you like to change or add?'
        : 'Add a note for our Senior Expert'
      : 'What extra detail would you like us to include?'
    : session.isReadyForPreview
    ? notedText || activeQuestion || 'Brief recorded.'
    : isTurnZero && activeWarmup.step === 'typing'
    ? tailoredTurnZero.heading
    : activeQuestion;

  const { displayed: typedHeading, isTyping: isHeadingTyping } = useTypewriterReveal(
    displayedHeadingSource,
    !sending
  );

  const isNameQuestion =
    !isTurnZero &&
    !showAddDetail &&
    /what name|name should appear|project name/i.test(activeQuestion);

  const hasInput = inputText.trim().length > 0;
  const hasChoiceCards = !showAddDetail && !isNameQuestion && quickChips.length >= 2;
  const showComposerSection = !hasChoiceCards || showCustomInput || hasInput;

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = inputText.trim();
    if (!cleaned || sending) return;
    triggerHaptic('medium');
    const wasPostPreviewTweak = session.hasPreview && showAddDetail;
    recordTelemetryEvent(session.id, 'submitted_scoping_answer', 'funnel', 'scoping', {
      length: cleaned.length,
      turnCount: session.turnCount,
      isPostPreviewTweak: wasPostPreviewTweak,
    });
    setInputText('');
    setShowAddDetail(false);
    setShowCustomInput(false);
    if (wasPostPreviewTweak && canLiveUpdateBlueprint && onUpdateBlueprint) {
      void onUpdateBlueprint(cleaned);
      return;
    }
    if (wasPostPreviewTweak) {
      setExpertNoteSaved(true);
    }
    void onSendMessage(cleaned);
  };

  const handleWarmupPick = (step: 1 | 2 | 3, value: string) => {
    if (warmupTimerRef.current !== null || warmupTransition || !onWarmupChange) return;
    triggerHaptic('medium');
    const sid = session.id && !session.id.startsWith('pending_') ? session.id : null;
    if (step === 1) {
      const isAuditPick = value === AUDIT_STAGE_VALUE;
      const switchingTrack = isAuditPick !== (activeWarmup.track === 'audit_nda');
      recordTelemetryEvent(sid, 'selected_warmup_stage', 'funnel', 'scoping', {
        value,
        ...(isAuditPick ? { track: 'audit_nda' } : {}),
      });
      setWarmupTransition({
        title: isAuditPick ? 'Setting up confidential review...' : 'Setting up your brief...',
        echo: value,
      });
      warmupTimerRef.current = window.setTimeout(() => {
        warmupTimerRef.current = null;
        setWarmupTransition(null);
        onWarmupChange({
          ...activeWarmup,
          stage: value,
          track: isAuditPick ? 'audit_nda' : 'new_build',
          ...(switchingTrack ? { forWho: '', goal: '', ndaFirst: false } : {}),
          step: 2,
        });
      }, WARMUP_TRANSITION_MS);
    } else if (step === 2) {
      const onAuditTrack = activeWarmup.track === 'audit_nda';
      recordTelemetryEvent(sid, 'selected_warmup_for', 'funnel', 'scoping', {
        value,
        ...(onAuditTrack ? { track: 'audit_nda' } : {}),
      });
      setWarmupTransition({
        title: onAuditTrack ? 'Preparing confidential NDA review...' : 'Checking project structure...',
        echo: value,
      });
      warmupTimerRef.current = window.setTimeout(() => {
        warmupTimerRef.current = null;
        setWarmupTransition(null);
        onWarmupChange({ ...activeWarmup, forWho: value, step: 3 });
      }, WARMUP_TRANSITION_MS);
    } else {
      const onAuditTrack = activeWarmup.track === 'audit_nda';
      recordTelemetryEvent(sid, 'selected_warmup_goal', 'funnel', 'scoping', {
        value,
        ...(onAuditTrack ? { track: 'audit_nda' } : {}),
      });
      setWarmupTransition({
        title: onAuditTrack ? 'Preparing confidential NDA review...' : 'Preparing your custom question...',
        echo: value,
      });
      warmupTimerRef.current = window.setTimeout(() => {
        warmupTimerRef.current = null;
        setWarmupTransition(null);
        onWarmupChange({ ...activeWarmup, goal: value, step: 'typing' });
      }, WARMUP_TRANSITION_MS);
    }
  };

  const handleQuickChip = (chip: string) => {
    if (sending) return;
    triggerHaptic('medium');
    recordTelemetryEvent(session.id, 'tapped_suggested_chip', 'funnel', 'scoping', {
      chip,
      turnCount: session.turnCount,
    });
    setInputText('');
    setShowAddDetail(false);
    setShowCustomInput(false);
    void onSendMessage(chip);
  };

  const projectDisplayName =
    session.extractedSpec.businessName?.trim() || getTypeDisplayLabel(session.projectType);
  const keyModules = session.extractedSpec.keyModules || [];

  const reviewingTitle =
    progressPercent >= 88
      ? reviewPhase === 0
        ? 'Recording your details...'
        : 'Locking your brief...'
      : progressPercent <= 25
      ? reviewPhase === 0
        ? 'Reading your message...'
        : 'Checking your idea...'
      : reviewPhase === 0
      ? 'Reviewing your answer...'
      : 'Updating your brief...';

  return (
    <main className="brief-screen anim-stage-enter">
      {/* Floating Pill Header — seamless continuity with Landing Page */}
      <header className="brief-topbar-pill">
        <div className="brief-header-left">
          <button
            type="button"
            className="brief-back-btn"
            aria-label="Back to selection"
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

      {/* Main Centered Executive Brief Stage */}
      <section className="brief-stage-wrap">
        {/* Compact Saved-So-Far Tray */}
        {qaPairs.length > 0 && (
          <div className="brief-history-shell anim-step-panel">
            <button
              type="button"
              className="brief-history-toggle"
              aria-expanded={historyOpen}
              onClick={() =>
                setHistoryOpen((prev) => {
                  const next = !prev;
                  recordTelemetryEvent(
                    session.id,
                    'toggled_saved_brief_drawer',
                    'engagement',
                    'scoping',
                    { open: next, pairCount: qaPairs.length }
                  );
                  return next;
                })
              }
            >
              <span className="brief-history-left">
                {progressPercent > 25 ? (
                  <>
                    <span className="brief-history-check">
                      <Check size={12} strokeWidth={3} />
                    </span>
                    <span>
                      {session.isReadyForPreview
                        ? 'Brief complete'
                        : `Project details · ${capturedCount} captured`}
                    </span>
                  </>
                ) : (
                  <span>Getting started · Tell us what you want to build</span>
                )}
              </span>
              <span className="brief-history-right">
                <span>{historyOpen ? 'Hide' : 'View'}</span>
                <ChevronDown
                  size={15}
                  className={`brief-history-chevron ${historyOpen ? 'is-open' : ''}`}
                />
              </span>
            </button>

            {historyOpen && (
              <div className="brief-history-list anim-step-panel">
                {qaPairs.map((pair, idx) => (
                  <div key={`${idx}-${pair.answer.slice(0, 16)}`} className="brief-history-item">
                    <div className="brief-history-q">{pair.question}</div>
                    <div className="brief-history-a">{pair.answer}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Executive Brief Card */}
        <div className="brief-card">
          {/* Dark-Forest Top Banner + Razor-Thin Progress Line */}
          <div className="brief-card-banner">
            <div className="brief-banner-left">
              <span className="brief-banner-kicker">
                {showAddDetail && session.hasPreview
                  ? isAuditWarmup
                    ? 'NOTE FOR SENIOR ENGINEER'
                    : canLiveUpdateBlueprint
                    ? 'UPDATE BLUEPRINT'
                    : 'NOTE FOR SENIOR EXPERT'
                  : session.isReadyForPreview
                  ? isAuditWarmup
                    ? 'CONFIDENTIAL PROJECT FILE · READY'
                    : 'PROJECT BRIEF · COMPLETE'
                  : warmupTransition
                  ? isAuditWarmup
                    ? 'SETTING UP REVIEW'
                    : 'SETTING UP BRIEF'
                  : sending
                  ? isAuditWarmup
                    ? 'UPDATING REVIEW'
                    : 'UPDATING BRIEF'
                  : isAuditWarmup
                  ? 'CONFIDENTIAL REVIEW · IN PROGRESS'
                  : 'PROJECT BRIEF · IN PROGRESS'}
              </span>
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
            <div
              className="brief-progress-fill"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Card Body: Updating | Warm-up Transition | Warm-up Taps | Ready for Preview | Active Question */}
          <div className="brief-card-body">
            {sending || warmupTransition ? (
              <div
                key="reviewing-state"
                className="brief-reviewing-panel brief-card-enter"
                role="status"
                aria-live="polite"
              >
                <div className="brief-reviewing-head">
                  <EngineeringMotionMark />
                  <div className="brief-reviewing-copy">
                    <div className="brief-reviewing-kicker">ALIAX ENGINEERING DESK</div>
                    <div
                      key={warmupTransition ? warmupTransition.title : reviewingTitle}
                      className="brief-reviewing-title anim-step-panel"
                    >
                      {warmupTransition ? warmupTransition.title : reviewingTitle}
                    </div>
                  </div>
                </div>

                {(warmupTransition ? warmupTransition.echo : latestUserAnswer) && (
                  <div className="brief-echo-box">
                    <span className="brief-echo-label">CAPTURED NOTE</span>
                    <p className="brief-echo-text">
                      &ldquo;{warmupTransition ? warmupTransition.echo : latestUserAnswer}&rdquo;
                    </p>
                  </div>
                )}

                {/* Upgraded Live Spec Drafting Visualizer */}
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
                      {warmupTransition ? 'Preparing...' : reviewPhase === 0 ? 'Analyzing...' : 'Updating...'}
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
                    <div className="brief-shimmer-bar brief-spec-shimmer" style={{ width: '92%' }} />
                    <div className="brief-shimmer-bar brief-spec-shimmer" style={{ width: '74%', animationDelay: '0.18s' }} />
                    <div className="brief-shimmer-bar brief-spec-shimmer" style={{ width: '56%', animationDelay: '0.36s' }} />
                  </div>
                  <div className="brief-spec-draft-pills">
                    <span className="brief-draft-pill brief-spec-shimmer" style={{ width: '96px' }} />
                    <span className="brief-draft-pill brief-spec-shimmer" style={{ width: '122px', animationDelay: '0.24s' }} />
                  </div>
                </div>
              </div>
            ) : isInWarmupFlow ? (
              <div
                key={`warmup-${activeWarmup.step}`}
                className="brief-form brief-card-enter"
              >
                <div className="brief-question-block">
                  <h1 className="brief-question-title">
                    {activeWarmup.step === 1
                      ? 'Where is this project right now?'
                      : activeWarmup.step === 2
                      ? isAuditWarmup
                        ? 'What do you need help with most?'
                        : 'Who will mainly use it?'
                      : isAuditWarmup
                      ? 'Do you have access to the code or admin?'
                      : 'What will people mainly do on it?'}
                  </h1>
                  <p className="brief-expectation-line">
                    Step {activeWarmup.step} of 3 &middot;{' '}
                    {activeWarmup.step === 1
                      ? 'Takes 2 minutes'
                      : isAuditWarmup
                      ? 'Confidential review'
                      : 'Free live preview'}
                  </p>
                </div>

                <div className="brief-choices-stack brief-stagger-1" role="group">
                  {(activeWarmup.step === 1
                    ? WARMUP_STEP_1_STAGE_OPTIONS
                    : activeWarmup.step === 2
                    ? isAuditWarmup
                      ? WARMUP_STEP_2_TRACK_B_OPTIONS
                      : WARMUP_STEP_2_TRACK_A_OPTIONS
                    : isAuditWarmup
                    ? WARMUP_STEP_3_TRACK_B_OPTIONS
                    : WARMUP_STEP_3_TRACK_A_OPTIONS
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className="brief-choice-card"
                      disabled={Boolean(warmupTransition)}
                      onClick={() =>
                        handleWarmupPick(activeWarmup.step as 1 | 2 | 3, opt.value)
                      }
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
            ) : session.isReadyForPreview && !showAddDetail ? (
              <div key="ready-state" className="brief-ready-panel brief-card-enter">
                <div className="brief-ready-badge">
                  <CheckCircle2 size={15} strokeWidth={2.4} />
                  <span>
                    {isAuditWarmup
                      ? session.hasPreview
                        ? 'Confidential file saved'
                        : 'Details complete'
                      : session.hasPreview
                      ? 'Blueprint saved'
                      : 'Brief complete'}
                  </span>
                </div>

                {expertNoteSaved && session.hasPreview && (
                  <div className="brief-noted-box">
                    <CheckCircle2 size={16} strokeWidth={2.4} className="brief-noted-icon" />
                    <p className="brief-noted-text">
                      {isAuditWarmup
                        ? 'Saved — your Senior Engineer will review this note alongside your confidential project file.'
                        : 'Saved — a Senior Expert will review your extra note alongside your blueprint.'}
                    </p>
                  </div>
                )}

                <h1 className="brief-question-title" aria-label={displayedHeadingSource}>
                  {typedHeading}
                  {isHeadingTyping && <span className="typewriter-caret" aria-hidden="true" />}
                </h1>

                {notedText && activeQuestion && (
                  <p className="brief-ready-sub brief-stagger-1">{activeQuestion}</p>
                )}

                {keyModules.length > 0 && (
                  <div className="brief-modules-box brief-stagger-2">
                    <div className="brief-modules-label">
                      {isAuditWarmup ? 'TECHNICAL REVIEW FOCUS' : 'PLANNED MODULES'}
                    </div>
                    <div className="brief-modules-grid">
                      {keyModules.slice(0, 6).map((mod) => (
                        <span key={mod} className="brief-module-tag">
                          <Check size={12} strokeWidth={2.8} />
                          <span>{mod}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  id="generate-preview-btn"
                  type="button"
                  className="brief-submit-btn is-ready anim-sheen brief-stagger-3"
                  onClick={() => {
                    triggerHaptic('medium');
                    recordTelemetryEvent(session.id, 'clicked_open_blueprint', 'funnel', 'scoping', {
                      hasPreview: session.hasPreview,
                    });
                    onGeneratePreview();
                  }}
                >
                  <span>
                    {isAuditWarmup
                      ? session.hasPreview
                        ? 'Return to Project File'
                        : 'Open Confidential Project File'
                      : session.hasPreview
                      ? 'Return to Blueprint'
                      : 'Open System Blueprint'}
                  </span>
                  <ArrowRight size={18} strokeWidth={2.4} />
                </button>

                <button
                  type="button"
                  className="brief-secondary-link brief-stagger-3"
                  onClick={() => {
                    setShowAddDetail(true);
                    window.setTimeout(() => textareaRef.current?.focus(), 60);
                  }}
                >
                  {session.hasPreview
                    ? isAuditWarmup
                      ? 'Add another note for your Senior Engineer'
                      : canLiveUpdateBlueprint
                      ? 'Change color, sections, or add a feature'
                      : 'Add a note for the Senior Expert'
                    : 'Add another detail first'}
                </button>
              </div>
            ) : (
              <form
                key={`question-${session.turnCount}-${showAddDetail ? 'add' : 'main'}`}
                className="brief-form brief-card-enter"
                onSubmit={handleSubmit}
              >
                {notedText && !showAddDetail && (
                  <div className="brief-noted-box">
                    <CheckCircle2 size={16} strokeWidth={2.4} className="brief-noted-icon" />
                    <p className="brief-noted-text">{notedText}</p>
                  </div>
                )}

                <div className="brief-question-block">
                  <h1 className="brief-question-title" aria-label={displayedHeadingSource}>
                    {typedHeading}
                    {isHeadingTyping && <span className="typewriter-caret" aria-hidden="true" />}
                  </h1>

                  {isTurnZero && (
                    <>
                      <p className="brief-question-helper brief-stagger-1">
                        {isAuditWarmup
                          ? 'High-level details are fine \u2014 we send a written confidentiality agreement before reviewing private code or details.'
                          : showNdaToggle && ndaFirst
                          ? 'High-level details are fine \u2014 private details wait for your written confidentiality agreement.'
                          : activeWarmup.goal
                          ? 'Plain words are fine \u2014 we\u2019ll build your preview from this.'
                          : session.projectType === 'website'
                          ? 'Plain words are fine \u2014 e.g. \u2018a store for shoes in Lagos\u2019 or \u2018a site where students find roommates\u2019.'
                          : session.projectType === 'mobile_app'
                          ? 'Plain words are fine \u2014 e.g. \u2018an app for ordering food\u2019 or \u2018an app where students find roommates\u2019.'
                          : 'Plain words are fine \u2014 e.g. \u2018a store for shoes in Lagos\u2019 or \u2018an app where students find roommates\u2019.'}
                      </p>
                      <p className="brief-expectation-line brief-stagger-1">
                        {isAuditWarmup || (showNdaToggle && ndaFirst)
                          ? 'NDA protected \u00b7 Confidential review'
                          : activeWarmup.goal
                          ? 'Almost there \u00b7 Free live preview'
                          : '3 quick questions \u00b7 Free live preview'}
                      </p>
                    </>
                  )}
                  {showAddDetail && session.hasPreview && (
                    <p className="brief-question-helper brief-stagger-1">
                      {isAuditWarmup
                        ? 'Write any extra note or question below. Your Senior Engineer will include it in your confidential technical review.'
                        : canLiveUpdateBlueprint
                        ? 'Want a different color, a new section, or an extra feature? Write it below and we will update your blueprint.'
                        : 'Write any color, layout, or feature note below. A Senior Expert will include it in your build.'}
                    </p>
                  )}
                </div>

                {/* Primary Interactive Choice Cards (positioned right under the question when options exist) */}
                {hasChoiceCards && (
                  <div className="brief-choices-stack brief-stagger-1" role="group" aria-label={activeQuestion}>
                    {quickChips.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        className="brief-choice-card"
                        disabled={sending}
                        onClick={() => handleQuickChip(chip)}
                      >
                        <span className="brief-choice-left">
                          <span className="brief-choice-radio" aria-hidden="true" />
                          <span className="brief-choice-text">{chip}</span>
                        </span>
                        <span className="brief-choice-arrow-pill" aria-hidden="true">
                          <ArrowRight size={14} strokeWidth={2.5} />
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Secondary toggle to write a custom answer when Choice Cards are primary */}
                {hasChoiceCards && !showComposerSection && (
                  <button
                    type="button"
                    className="brief-custom-toggle brief-stagger-2"
                    onClick={() => {
                      setShowCustomInput(true);
                      window.setTimeout(() => textareaRef.current?.focus(), 60);
                    }}
                  >
                    <span className="brief-custom-toggle-left">
                      <PencilLine size={14} strokeWidth={2.2} />
                      <span>Or type a different answer</span>
                    </span>
                    <ChevronDown size={15} strokeWidth={2.2} />
                  </button>
                )}

                {/* Studio Composer + Submit (primary for open questions/name, expandable for choice questions) */}
                {showComposerSection && (
                  <>
                    {showNdaToggle && ndaFirst && (
                      <div
                        className="anim-fade-in"
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 8,
                          padding: '9px 12px',
                          borderRadius: 12,
                          background: '#ecfdf5',
                          border: '1px solid #a7f3d0',
                          color: '#065f46',
                          fontSize: 12.5,
                          lineHeight: 1.4,
                          marginBottom: 10,
                        }}
                      >
                        <Lock size={14} strokeWidth={2.4} style={{ flexShrink: 0, marginTop: 2 }} />
                        <span>
                          Confidentiality mode on &mdash; share just the general category for now;
                          private details wait for your written agreement.
                        </span>
                      </div>
                    )}

                    <div className={`brief-composer-frame brief-stagger-2 ${hasInput ? 'has-value' : ''}`}>
                      <div className="brief-composer-header">
                        <span className="brief-composer-label">
                          {isNameQuestion
                            ? session.projectType === 'mobile_app'
                              ? 'NAME ON YOUR APP'
                              : session.projectType === 'website'
                              ? 'NAME ON YOUR WEBSITE'
                              : 'NAME ON YOUR APP & SITE'
                            : isTurnZero
                            ? isAuditWarmup
                              ? 'PROJECT DETAILS'
                              : 'YOUR IDEA'
                            : 'YOUR ANSWER'}
                        </span>
                        {(hasInput || isTurnZero || isNameQuestion) && (
                          <span className={`brief-composer-status ${hasInput ? 'is-active' : ''}`}>
                            <span className="brief-composer-dot" />
                            <span>
                              {hasInput ? 'Ready' : isTurnZero ? 'Plain words' : 'Short name'}
                            </span>
                          </span>
                        )}
                      </div>

                      <label htmlFor="chat-message-input" className="sr-only">
                        Your answer
                      </label>

                      {isNameQuestion ? (
                        <input
                          ref={nameInputRef}
                          id="chat-message-input"
                          type="text"
                          className="brief-single-input"
                          placeholder={getContextualPlaceholder(
                            session.projectType,
                            activeQuestion,
                            isTurnZero,
                            true
                          )}
                          value={inputText}
                          disabled={sending}
                          autoComplete="organization"
                          onChange={(e) => setInputText(e.target.value)}
                        />
                      ) : (
                        <textarea
                          ref={textareaRef}
                          id="chat-message-input"
                          className="brief-textarea"
                          rows={isTurnZero ? 3 : 2}
                          placeholder={
                            showAddDetail && session.hasPreview
                              ? isAuditWarmup
                                ? 'e.g. Built with Flutter & Firebase, main priority is login bug fixes...'
                                : 'e.g. Change color to green, remove red, or add a new feature...'
                              : showNdaToggle && ndaFirst
                              ? 'e.g. Social media app, fintech platform, or logistics tool...'
                              : isTurnZero && activeWarmup.goal
                              ? tailoredTurnZero.placeholder
                              : getContextualPlaceholder(
                                  session.projectType,
                                  activeQuestion,
                                  isTurnZero,
                                  false
                                )
                          }
                          value={inputText}
                          disabled={sending}
                          onChange={(e) => setInputText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                              e.preventDefault();
                              handleSubmit();
                            }
                          }}
                        />
                      )}
                    </div>

                    {showNdaToggle && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={ndaFirst}
                        disabled={sending}
                        onClick={handleToggleNdaFirst}
                        className="brief-stagger-2"
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 11,
                          padding: '10px 12px',
                          marginTop: 10,
                          borderRadius: 13,
                          border: ndaFirst ? '1.5px solid #059669' : '1px solid #d5e2dc',
                          background: ndaFirst ? '#f0fdf7' : '#f8fbf9',
                          textAlign: 'left',
                          cursor: sending ? 'not-allowed' : 'pointer',
                          transition: 'border-color 140ms ease, background 140ms ease',
                        }}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            width: 19,
                            height: 19,
                            borderRadius: 6,
                            border: ndaFirst ? '1.5px solid #059669' : '1.5px solid #94a3b8',
                            background: ndaFirst ? '#059669' : '#ffffff',
                            color: '#ffffff',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {ndaFirst && <Check size={13} strokeWidth={3} />}
                        </span>
                        <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
                          <span
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: ndaFirst ? '#064e3b' : '#0f172a',
                              lineHeight: 1.25,
                            }}
                          >
                            Need a confidentiality agreement first?
                          </span>
                          <span
                            style={{
                              fontSize: 11.5,
                              color: ndaFirst ? '#047857' : '#64748b',
                              lineHeight: 1.25,
                            }}
                          >
                            Written NDA before sharing private details
                          </span>
                        </span>
                      </button>
                    )}

                    <div className="brief-actions-col brief-stagger-3">
                      <button
                        id="chat-send-btn"
                        type="submit"
                        className={`brief-submit-btn ${hasInput ? 'is-ready anim-sheen' : ''}`}
                        disabled={sending || !hasInput}
                      >
                        <span>
                          {showAddDetail && session.hasPreview
                            ? isAuditWarmup
                              ? 'Save Note for Senior Engineer'
                              : canLiveUpdateBlueprint
                              ? 'Update Blueprint'
                              : 'Save Note for Senior Expert'
                            : 'Continue'}
                        </span>
                        <ArrowRight size={18} strokeWidth={2.4} />
                      </button>

                      {hasChoiceCards && !hasInput && (
                        <button
                          type="button"
                          className="brief-secondary-link"
                          onClick={() => setShowCustomInput(false)}
                        >
                          Back to options above
                        </button>
                      )}

                      {showAddDetail && session.isReadyForPreview && (
                        <button
                          type="button"
                          className="brief-secondary-link"
                          onClick={() => {
                            if (session.hasPreview) {
                              onGeneratePreview();
                            } else {
                              setShowAddDetail(false);
                            }
                          }}
                        >
                          {session.hasPreview
                            ? isAuditWarmup
                              ? 'Return to Project File'
                              : 'Return to Current Blueprint'
                            : 'Back to preview launch'}
                        </button>
                      )}
                    </div>
                  </>
                )}

                {/* Secondary full-width Choice Card for single-fallback prompts (e.g. "I don't have a name yet") */}
                {!showAddDetail && !hasChoiceCards && quickChips.length > 0 && (
                  <div className="brief-alt-option-wrap brief-stagger-3">
                    <div className="brief-or-divider" aria-hidden="true">
                      <span>OR</span>
                    </div>
                    <div className="brief-choices-stack">
                      {quickChips.map((chip) => {
                        const isNoNameChip = /don'?t have a name/i.test(chip);
                        return (
                          <button
                            key={chip}
                            type="button"
                            className="brief-choice-card is-secondary"
                            disabled={sending}
                            onClick={() => handleQuickChip(chip)}
                          >
                            <span className="brief-choice-left">
                              <span className="brief-choice-radio" aria-hidden="true" />
                              <span className="brief-choice-copy">
                                <span className="brief-choice-text">{chip}</span>
                                {isNoNameChip && (
                                  <span className="brief-choice-sub">
                                    We&apos;ll assign a working name you can change later
                                  </span>
                                )}
                              </span>
                            </span>
                            <span className="brief-choice-arrow-pill" aria-hidden="true">
                              <ArrowRight size={14} strokeWidth={2.5} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Quiet Privacy & Trust Anchor */}
      <footer className="brief-footer-note">
        <Lock size={11} strokeWidth={2.4} />
        <span>
          Private brief · {config.companyName} (CAC {config.cacNumber}) · Free to scope
        </span>
      </footer>
    </main>
  );
}
