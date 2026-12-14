import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Lock,
  Sparkles,
} from 'lucide-react';
import type {
  ProjectSessionDTO,
  ProjectType,
  PublicPlatformConfig,
  ScopingMessageDTO,
} from '../types';

interface ScopingArchitectChatProps {
  session: ProjectSessionDTO;
  config: PublicPlatformConfig;
  messages: ScopingMessageDTO[];
  sending: boolean;
  onSendMessage: (text: string) => Promise<void> | void;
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
    return 'What should this mobile app do, and who will use it?';
  }
  if (projectType === 'website') {
    return 'What should this website do, and who is it for?';
  }
  return 'What should this website and mobile app do, and who are they for?';
}

function getTurnZeroPlaceholder(projectType: ProjectType): string {
  if (projectType === 'mobile_app') {
    return 'e.g. People can sign up on their phone, browse services or items, place orders, and get updates...';
  }
  if (projectType === 'website') {
    return 'e.g. People can visit to see what is offered, send requests, book, or pay online...';
  }
  return 'e.g. Users can access it on a mobile app while everything is tracked and managed on the website...';
}

export function ScopingArchitectChat({
  session,
  config,
  messages,
  sending,
  onSendMessage,
  onGeneratePreview,
  onBackToPresets,
}: ScopingArchitectChatProps) {
  const [inputText, setInputText] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [showAddDetail, setShowAddDetail] = useState(false);
  const [reviewPhase, setReviewPhase] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Cycle reviewing copy smoothly while waiting for the desk response
  useEffect(() => {
    if (!sending) return;
    const t0 = window.setTimeout(() => setReviewPhase(0), 0);
    const t1 = window.setTimeout(() => setReviewPhase(1), 950);
    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
    };
  }, [sending]);

  // Parse messages into:
  // 1) Past substantive Q&A pairs (for the compact "Saved so far" tray)
  // 2) Current active assistant turn (optional "Noted" callout + main Question + suggested chips)
  const { qaPairs, notedText, activeQuestion, quickChips, latestUserAnswer } = useMemo(() => {
    const filtered = messages.filter((m, idx) => {
      // Skip initial auto-seeded preset bubble + legacy "Okay" seed row
      if (idx === 0 && m.role === 'user' && OPENING_PRESETS.has(m.content.trim())) {
        return false;
      }
      if (m.role === 'assistant' && m.content.trim().toLowerCase() === 'okay' && idx <= 2) {
        return false;
      }
      return true;
    });

    // Collect trailing assistant messages as the current active prompt
    let trailingStart = filtered.length;
    while (trailingStart > 0 && filtered[trailingStart - 1]?.role === 'assistant') {
      trailingStart -= 1;
    }
    const activeAssistants = filtered.slice(trailingStart);
    const earlierMessages = filtered.slice(0, trailingStart);

    // Pair earlier user answers with the question that preceded them
    const pairs: Array<{ question: string; answer: string }> = [];
    let lastAssistantQuestion = getUniversalOpeningQuestion(session.projectType);
    for (const msg of earlierMessages) {
      if (msg.role === 'assistant') {
        lastAssistantQuestion = msg.content.trim();
      } else if (msg.role === 'user') {
        pairs.push({
          question: lastAssistantQuestion,
          answer: msg.content.trim(),
        });
      }
    }

    // Also capture the most recent user message (useful while `sending === true`)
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

  // Endowed progress: starts at 25% because they already selected project type,
  // smoothly advances to 100% and never drops backwards.
  const progressPercent = useMemo(() => {
    if (session.isReadyForPreview) return 100;
    const mapped = Math.round(25 + (session.readinessPercent || 0) * 0.72);
    const floorByTurn =
      session.turnCount === 0
        ? 25
        : session.turnCount === 1
        ? 55
        : session.turnCount === 2
        ? 78
        : 90;
    return Math.min(96, Math.max(25, mapped, floorByTurn));
  }, [session.isReadyForPreview, session.readinessPercent, session.turnCount]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = inputText.trim();
    if (!cleaned || sending) return;
    setInputText('');
    setShowAddDetail(false);
    void onSendMessage(cleaned);
  };

  const handleQuickChip = (chip: string) => {
    if (sending) return;
    setInputText('');
    setShowAddDetail(false);
    void onSendMessage(chip);
  };

  const isTurnZero = session.turnCount === 0 && qaPairs.length === 0;
  const projectDisplayName =
    session.extractedSpec.businessName?.trim() || getTypeDisplayLabel(session.projectType);
  const keyModules = session.extractedSpec.keyModules || [];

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
        {/* Compact Saved-So-Far Tray (Endowment Momentum, Turn 1+) */}
        {qaPairs.length > 0 && (
          <div className="brief-history-shell anim-step-panel">
            <button
              type="button"
              className="brief-history-toggle"
              aria-expanded={historyOpen}
              onClick={() => setHistoryOpen((prev) => !prev)}
            >
              <span className="brief-history-left">
                <span className="brief-history-check">
                  <Check size={12} strokeWidth={3} />
                </span>
                <span>
                  Brief saved · {qaPairs.length}{' '}
                  {qaPairs.length === 1 ? 'answer' : 'answers'} captured
                </span>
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
                {session.isReadyForPreview
                  ? 'BRIEF COMPLETE'
                  : sending
                  ? 'REVIEWING BRIEF'
                  : `PROJECT BRIEF · STEP ${Math.min(qaPairs.length + 1, 4)}`}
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

          {/* Card Body: Reviewing | Ready for Preview | Active Question */}
          <div className="brief-card-body">
            {sending ? (
              <div className="brief-reviewing-panel anim-step-panel" role="status" aria-live="polite">
                <div className="brief-reviewing-head">
                  <div className="brief-reviewing-orb pulse-verify">
                    <Sparkles size={18} strokeWidth={2.2} />
                  </div>
                  <div>
                    <div className="brief-reviewing-kicker">ALIAX ENGINEERING DESK</div>
                    <div className="brief-reviewing-title">
                      {reviewPhase === 0
                        ? 'Reading what you wrote...'
                        : 'Preparing your next question...'}
                    </div>
                  </div>
                </div>

                {latestUserAnswer && (
                  <div className="brief-echo-box">
                    <span className="brief-echo-label">YOUR NOTE</span>
                    <p className="brief-echo-text">&ldquo;{latestUserAnswer}&rdquo;</p>
                  </div>
                )}

                <div className="brief-shimmer-lines" aria-hidden="true">
                  <div className="brief-shimmer-bar brief-light-shimmer" style={{ width: '82%' }} />
                  <div className="brief-shimmer-bar brief-light-shimmer" style={{ width: '58%' }} />
                </div>
              </div>
            ) : session.isReadyForPreview && !showAddDetail ? (
              <div className="brief-ready-panel anim-step-panel">
                <div className="brief-ready-badge">
                  <CheckCircle2 size={16} strokeWidth={2.4} />
                  <span>Ready to preview</span>
                </div>

                <h1 className="brief-question-title">
                  {notedText || activeQuestion || 'Your project brief is ready.'}
                </h1>

                {notedText && activeQuestion && (
                  <p className="brief-ready-sub">{activeQuestion}</p>
                )}

                {keyModules.length > 0 && (
                  <div className="brief-modules-box">
                    <div className="brief-modules-label">INCLUDED IN YOUR PREVIEW</div>
                    <div className="brief-modules-grid">
                      {keyModules.slice(0, 4).map((mod) => (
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
                  className="brief-submit-btn anim-sheen"
                  onClick={onGeneratePreview}
                >
                  <span>View Live Preview</span>
                  <ArrowRight size={18} strokeWidth={2.4} />
                </button>

                <button
                  type="button"
                  className="brief-secondary-link"
                  onClick={() => {
                    setShowAddDetail(true);
                    window.setTimeout(() => textareaRef.current?.focus(), 60);
                  }}
                >
                  Add another detail before preview
                </button>
              </div>
            ) : (
              <form className="brief-form anim-step-panel" onSubmit={handleSubmit}>
                {notedText && !showAddDetail && (
                  <div className="brief-noted-box">
                    <CheckCircle2 size={16} strokeWidth={2.4} className="brief-noted-icon" />
                    <p className="brief-noted-text">{notedText}</p>
                  </div>
                )}

                <div className="brief-question-block">
                  <h1 className="brief-question-title">
                    {showAddDetail
                      ? 'What extra detail would you like us to include?'
                      : activeQuestion}
                  </h1>

                  {isTurnZero && (
                    <p className="brief-question-helper">
                      Explain it in simple words — 1 or 2 sentences is enough.
                    </p>
                  )}
                </div>

                {!showAddDetail && quickChips.length > 0 && (
                  <div className="brief-chips-section">
                    <div className="brief-chips-caption">QUICK OPTIONS (OR TYPE BELOW)</div>
                    <div className="brief-chips-row">
                      {quickChips.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          className="brief-chip-btn"
                          disabled={sending}
                          onClick={() => handleQuickChip(chip)}
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="brief-input-wrap">
                  <label htmlFor="chat-message-input" className="sr-only">
                    Your answer
                  </label>
                  <textarea
                    ref={textareaRef}
                    id="chat-message-input"
                    className={`brief-textarea ${isTurnZero ? 'is-tall' : ''}`}
                    rows={isTurnZero ? 4 : 3}
                    placeholder={
                      isTurnZero
                        ? getTurnZeroPlaceholder(session.projectType)
                        : 'Type your answer here...'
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
                </div>

                <div className="brief-actions-col">
                  <button
                    id="chat-send-btn"
                    type="submit"
                    className={`brief-submit-btn ${inputText.trim() ? 'anim-sheen' : ''}`}
                    disabled={sending || !inputText.trim()}
                  >
                    <span>Continue</span>
                    <ArrowRight size={18} strokeWidth={2.4} />
                  </button>

                  {showAddDetail && session.isReadyForPreview && (
                    <button
                      type="button"
                      className="brief-secondary-link"
                      onClick={() => setShowAddDetail(false)}
                    >
                      Back to preview launch
                    </button>
                  )}
                </div>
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
