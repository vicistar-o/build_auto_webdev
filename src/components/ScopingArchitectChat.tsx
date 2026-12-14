import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2, Send } from 'lucide-react';
import type { ProjectSessionDTO, ScopingMessageDTO } from '../types';

interface ScopingArchitectChatProps {
  session: ProjectSessionDTO;
  messages: ScopingMessageDTO[];
  sending: boolean;
  isTyping?: boolean;
  isFreshEntry?: boolean;
  onSendMessage: (text: string) => Promise<void> | void;
  onGeneratePreview: () => void;
  onBackToPresets: () => void;
}

export function ScopingArchitectChat({
  session,
  messages,
  sending,
  isTyping,
  isFreshEntry = false,
  onSendMessage,
  onGeneratePreview,
  onBackToPresets,
}: ScopingArchitectChatProps) {
  const [inputText, setInputText] = useState('');

  // Fresh entry staggered typing choreography (Okay -> typing -> Prompt question)
  const isInitialOpening =
    isFreshEntry &&
    session.turnCount === 0 &&
    messages.length <= 3;

  const [openingStep, setOpeningStep] = useState<number>(() => (isInitialOpening ? 0 : 4));

  const shouldAnimateOnMountRef = useRef(isInitialOpening);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!shouldAnimateOnMountRef.current) {
      return;
    }
    const t1 = window.setTimeout(() => setOpeningStep(1), 300);  // typing... (~2.2s)
    const t2 = window.setTimeout(() => setOpeningStep(2), 2500); // "Okay"
    const t3 = window.setTimeout(() => setOpeningStep(3), 3150); // pause -> typing... (~2.2s)
    const t4 = window.setTimeout(() => setOpeningStep(4), 5350); // Prompt question
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, []);

  const effectiveTyping = isTyping ?? sending;

  // Scroll smoothly on message updates / typing
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, effectiveTyping, openingStep]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = inputText.trim();
    if (!cleaned || sending) return;
    setInputText('');
    shouldAnimateOnMountRef.current = false;
    setOpeningStep(4);
    void onSendMessage(cleaned);
  };

  // Compute visible bubbles
  let displayedMessages: ScopingMessageDTO[] = messages;
  let showTyping = effectiveTyping;

  if (messages.length <= 3 && session.turnCount === 0 && openingStep < 4) {
    // Hardcoded opening sequence while hiding un-revealed greeting rows
    const selectionMsg = messages[0] || {
      id: -1,
      role: 'user' as const,
      content:
        session.projectType === 'mobile_app'
          ? 'I want to build a Mobile App'
          : session.projectType === 'website'
          ? 'I want to build a Website'
          : 'I want Both (Website + Mobile App)',
      suggestedReplies: [],
      createdAt: '',
    };
    const okayMsg = messages[1] || {
      id: -2,
      role: 'assistant' as const,
      content: 'Okay',
      suggestedReplies: [],
      createdAt: '',
    };

    if (openingStep === 0) {
      displayedMessages = [selectionMsg];
      showTyping = false;
    } else if (openingStep === 1) {
      displayedMessages = [selectionMsg];
      showTyping = true;
    } else if (openingStep === 2) {
      displayedMessages = [selectionMsg, okayMsg];
      showTyping = false;
    } else {
      displayedMessages = [selectionMsg, okayMsg];
      showTyping = true;
    }
  }

  const lastMessage = displayedMessages[displayedMessages.length - 1];
  const dynamicChips =
    !sending &&
    session.turnCount > 0 &&
    !session.isReadyForPreview &&
    lastMessage?.role === 'assistant'
      ? lastMessage.suggestedReplies
      : [];

  return (
    <section className="chat-fullscreen anim-stage-enter">
      {/* Minimal Top Chrome Only */}
      <header className="chat-minimal-top">
        <button
          type="button"
          className="chat-back-btn"
          aria-label="Back to selection"
          onClick={onBackToPresets}
        >
          <ArrowLeft size={17} />
        </button>
        <div className="chat-portal-title">Aliax Services · Engineering Portal</div>
        <div style={{ width: 36 }} aria-hidden="true" />
      </header>

      {/* Scrollable Conversation Area */}
      <div className="chat-scroll-area" role="log" aria-live="polite">
        {displayedMessages.map((msg, idx) => (
          <div
            key={`${msg.id}-${idx}`}
            className={`msg-row ${msg.role} anim-chat-msg`}
          >
            <div className="msg-bubble">{msg.content}</div>
          </div>
        ))}

        {showTyping && (
          <div className="msg-row assistant anim-chat-msg">
            <div className="typing-bubble" aria-label="Typing">
              <span className="typing-dot" />
              <span className="typing-dot" />
              <span className="typing-dot" />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Preview Ready Primary CTA */}
      {session.isReadyForPreview && !sending && (
        <div className="preview-launch-bar anim-slide-up">
          <button
            id="generate-preview-btn"
            type="button"
            className="btn btn-emerald btn-full"
            onClick={onGeneratePreview}
          >
            <span>View Live Preview</span>
            <ArrowRight size={18} />
          </button>
        </div>
      )}

      {/* Dynamic A/B Quick Chips ONLY on explicit AI choice turns (> 0) */}
      {dynamicChips.length > 0 && (
        <div className="chat-chips-row anim-slide-up">
          {dynamicChips.map((chip) => (
            <button
              key={chip}
              type="button"
              className="chip-btn"
              disabled={sending}
              onClick={() => void onSendMessage(chip)}
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      {/* Clean Sticky Mobile Input Bar (Zero mic button) */}
      <form className="chat-composer-bar" onSubmit={handleSubmit}>
        <textarea
          id="chat-message-input"
          className="chat-input"
          rows={1}
          placeholder="Reply..."
          value={inputText}
          disabled={sending}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
        />

        <button
          id="chat-send-btn"
          type="submit"
          className="chat-send-btn"
          aria-label="Send message"
          disabled={sending || !inputText.trim()}
        >
          {sending ? <Loader2 size={18} className="spin" /> : <Send size={17} />}
        </button>
      </form>
    </section>
  );
}
