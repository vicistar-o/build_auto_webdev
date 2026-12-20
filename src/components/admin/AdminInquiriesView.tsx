import { ExternalLink, Inbox, MessageSquare } from 'lucide-react';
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
      <div className="adm-section-stack">
        <div className="adm-card">
          <div className="adm-empty">
            <Inbox size={24} />
            <p>No exit-intent questions submitted yet.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="adm-section-stack">
      <div className="adm-user-list">
        {inquiries.map((inq) => {
          const sessionId = inq.session_id;
          const waHref = buildWhatsAppHref(
            inq.whatsapp_contact,
            'NG',
            `Hello, this is ${engineerLabel} from Aliax Services replying to your question: "${inq.question}"`
          );

          return (
            <article key={inq.id} className="adm-card">
              <div className="adm-card-head">
                <div>
                  <strong className="adm-mono" style={{ fontSize: 14 }}>
                    {inq.whatsapp_contact}
                  </strong>
                  <div className="adm-user-meta">
                    From {humanizeStep(inq.from_step)} · {formatTimeAgo(inq.created_at)}
                  </div>
                </div>
                <span className="adm-badge adm-badge--amber">
                  ₦{Number(inq.price_seen || 0).toLocaleString()}
                </span>
              </div>

              <p style={{ margin: '0 0 10px', fontSize: 14, lineHeight: 1.5 }}>{inq.question}</p>

              <div className="adm-user-meta" style={{ marginBottom: 12 }}>
                Anchor shown: ₦{Number(inq.anchor_price_seen || 0).toLocaleString()}
              </div>

              <div className="adm-user-actions">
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
                    <ExternalLink size={13} />
                    <span>Open Session</span>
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
