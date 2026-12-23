import { HelpCircle, MessageSquare, User } from 'lucide-react';
import {
  buildWhatsAppHref,
  formatTimeAgo,
  humanizeStep,
  type AdminInquiry,
} from './adminUtils';

export interface AdminInquiriesViewProps {
  inquiries: AdminInquiry[];
  leadEngineerName: string;
  onOpenSession: (sessionId: string) => void;
}

export function AdminInquiriesView({
  inquiries,
  leadEngineerName,
  onOpenSession,
}: AdminInquiriesViewProps) {
  const engineerLabel = leadEngineerName || 'Victor';

  if (inquiries.length === 0) {
    return (
      <div className="adm-stack">
        <div className="adm-card">
          <div className="adm-empty">
            <HelpCircle size={24} />
            <p>No questions yet. Anyone who asks a question before paying appears here.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="adm-stack">
      <div className="adm-list">
        {inquiries.map((inq) => {
          const sessionId = inq.session_id;
          const waHref = buildWhatsAppHref(
            inq.whatsapp_contact,
            'NG',
            `Hello, this is ${engineerLabel} from Aliax Services replying to your question: "${inq.question}"`
          );

          return (
            <article key={inq.id} className="adm-card">
              <div className="adm-card-head" style={{ marginBottom: 10 }}>
                <div>
                  <strong className="adm-mono" style={{ fontSize: 14, color: 'var(--adm-forest)' }}>
                    {inq.whatsapp_contact}
                  </strong>
                  <div className="adm-person-meta">
                    Asked from {humanizeStep(inq.from_step)} · {formatTimeAgo(inq.created_at)}
                  </div>
                </div>
                <span className="adm-badge adm-badge--amber">
                  ₦{Number(inq.price_seen || 0).toLocaleString()}
                </span>
              </div>

              <div className="adm-quote-box" style={{ marginBottom: 12 }}>
                {inq.question}
              </div>

              <div className="adm-person-actions" style={{ justifyContent: 'flex-start' }}>
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="adm-btn adm-btn--emerald adm-btn--sm"
                  >
                    <MessageSquare size={14} />
                    <span>Reply on WhatsApp</span>
                  </a>
                )}
                {sessionId && (
                  <button
                    type="button"
                    className="adm-btn adm-btn--outline adm-btn--sm"
                    onClick={() => onOpenSession(sessionId)}
                  >
                    <User size={13} />
                    <span>View Person</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
