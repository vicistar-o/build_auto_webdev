import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  MessageSquare,
  Receipt,
  Sparkles,
} from 'lucide-react';
import type { FunnelDropoffStep, ProjectSessionDTO } from '../../types';
import {
  buildWhatsAppHref,
  formatTimeAgo,
  getPersonDisplay,
  getSessionAmountDisplay,
  getTrackLabel,
  type AdminMetrics,
  type UserFilter,
} from './adminUtils';

export interface AdminOverviewViewProps {
  metrics: AdminMetrics | null;
  funnelDropoff: FunnelDropoffStep[];
  hotLeads: ProjectSessionDTO[];
  pendingProofs: ProjectSessionDTO[];
  inquiryCount: number;
  leadEngineerName: string;
  onOpenSession: (id: string) => void;
  onJumpToUsers: (filter: UserFilter) => void;
  onJumpToInquiries: () => void;
}

export function AdminOverviewView({
  metrics,
  funnelDropoff,
  hotLeads,
  pendingProofs,
  inquiryCount,
  leadEngineerName,
  onOpenSession,
  onJumpToUsers,
  onJumpToInquiries,
}: AdminOverviewViewProps) {
  const [funnelExpanded, setFunnelExpanded] = useState(true);

  const biggestDrop = useMemo(() => {
    let worst: FunnelDropoffStep | null = null;
    for (const step of funnelDropoff) {
      if (step.dropFromPrev > 0 && (!worst || step.dropFromPrev > worst.dropFromPrev)) {
        worst = step;
      }
    }
    return worst;
  }, [funnelDropoff]);

  const engineerLabel = leadEngineerName || 'Victor';

  if (!metrics) {
    return (
      <div className="adm-card">
        <div className="adm-loading">
          <span className="adm-spin" />
          <span>Loading your numbers…</span>
        </div>
      </div>
    );
  }

  const total = metrics.totalSessions || 0;
  const pct = (n: number) => (total > 0 ? `${Math.round((n / total) * 100)}%` : '0%');

  return (
    <div className="adm-stack">
      {/* HERO REVENUE CARD */}
      <section className="adm-hero-card" aria-label="Revenue">
        <div className="adm-hero-top">
          <div>
            <div className="adm-hero-label">Confirmed Revenue</div>
            <div className="adm-hero-amount">
              ₦{Number(metrics.revenueNgn || 0).toLocaleString()}
            </div>
          </div>
          {metrics.proofsUploaded > 0 && (
            <button
              type="button"
              className="adm-hero-alert-pill"
              onClick={() => onJumpToUsers('paid')}
            >
              {metrics.proofsUploaded} receipt{metrics.proofsUploaded === 1 ? '' : 's'} waiting
            </button>
          )}
        </div>
        <div className="adm-hero-meta">
          {metrics.paidCount} paid project{metrics.paidCount === 1 ? '' : 's'} · {total} total visitor
          {total === 1 ? '' : 's'}
        </div>
      </section>

      {/* CLEAN 2x2 KPI GRID */}
      <section className="adm-kpi-grid" aria-label="Funnel numbers">
        <button type="button" className="adm-kpi" onClick={() => onJumpToUsers('all')}>
          <span className="adm-kpi-label">Started Brief</span>
          <strong className="adm-kpi-val">{total}</strong>
          <span className="adm-kpi-sub">All visitors</span>
        </button>

        <button type="button" className="adm-kpi" onClick={() => onJumpToUsers('all')}>
          <span className="adm-kpi-label">Previews Built</span>
          <strong className="adm-kpi-val">{metrics.previewsGenerated}</strong>
          <span className="adm-kpi-sub">{pct(metrics.previewsGenerated)} finished brief</span>
        </button>

        <button type="button" className="adm-kpi" onClick={() => onJumpToUsers('leads')}>
          <span className="adm-kpi-label">WhatsApp Saved</span>
          <strong className="adm-kpi-val">{metrics.contactsCaptured}</strong>
          <span className="adm-kpi-sub">{pct(metrics.contactsCaptured)} gave phone</span>
        </button>

        <button type="button" className="adm-kpi" onClick={() => onJumpToUsers('paid')}>
          <span className="adm-kpi-label">Paid</span>
          <strong className="adm-kpi-val">{metrics.paidCount}</strong>
          <span className="adm-kpi-sub">
            {metrics.proofsUploaded > 0
              ? `${metrics.proofsUploaded} waiting approval`
              : 'All caught up'}
          </span>
        </button>
      </section>

      {/* PENDING TRANSFER RECEIPTS */}
      {pendingProofs.length > 0 && (
        <section className="adm-card adm-card--amber" aria-label="Receipts waiting approval">
          <div className="adm-card-head">
            <div>
              <h2 className="adm-card-title">
                <Receipt size={16} />
                <span>Approve Receipts ({pendingProofs.length})</span>
              </h2>
              <p className="adm-card-sub">Tap a receipt to inspect and mark paid</p>
            </div>
          </div>
          <div className="adm-list">
            {pendingProofs.slice(0, 4).map((s) => {
              const person = getPersonDisplay(s);
              const waHref = buildWhatsAppHref(
                s.notifContact,
                s.visitorCountry,
                `Hello ${s.ownerName || ''}, this is ${engineerLabel} from Aliax Services checking your payment receipt for ${s.projectTitle || 'your project'} (#${s.referenceCode}).`
              );
              return (
                <div
                  key={s.id}
                  className="adm-person-card"
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenSession(s.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenSession(s.id);
                    }
                  }}
                >
                  <div className="adm-person-top">
                    <div className="adm-avatar adm-avatar--amber">{person.initials}</div>
                    <div className="adm-person-id">
                      <div className="adm-person-name">{person.title}</div>
                      <div className="adm-person-meta">
                        #{s.referenceCode} · {formatTimeAgo(s.updatedAt || s.createdAt)}
                      </div>
                    </div>
                    <strong className="adm-mono adm-amount-tag">{getSessionAmountDisplay(s)}</strong>
                  </div>
                  <div className="adm-person-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="adm-btn adm-btn--emerald adm-btn--sm"
                      onClick={() => onOpenSession(s.id)}
                    >
                      Review &amp; Approve
                    </button>
                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="adm-btn adm-btn--outline adm-btn--sm"
                      >
                        <MessageSquare size={13} />
                        <span>WhatsApp</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* UNANSWERED QUESTIONS SHORTCUT */}
      {inquiryCount > 0 && (
        <section className="adm-card">
          <div className="adm-card-head" style={{ marginBottom: 0 }}>
            <div>
              <h2 className="adm-card-title">
                <HelpCircle size={16} />
                <span>
                  {inquiryCount} Visitor Question{inquiryCount === 1 ? '' : 's'}
                </span>
              </h2>
              <p className="adm-card-sub">People waiting for an answer before paying</p>
            </div>
            <button
              type="button"
              className="adm-btn adm-btn--primary adm-btn--sm"
              onClick={onJumpToInquiries}
            >
              <span>Answer</span>
              <ArrowUpRight size={14} />
            </button>
          </div>
        </section>
      )}

      {/* SIMPLE CONVERSION FUNNEL */}
      {funnelDropoff.length > 0 && (
        <section className="adm-card" aria-label="Where people stop">
          <div className="adm-card-head">
            <div>
              <h2 className="adm-card-title">Where People Stop</h2>
              {biggestDrop && (
                <p className="adm-drop-chip">
                  Biggest drop: {biggestDrop.label} (-{biggestDrop.dropFromPrev})
                </p>
              )}
            </div>
            <button
              type="button"
              className="adm-btn adm-btn--ghost adm-btn--sm"
              onClick={() => setFunnelExpanded((v) => !v)}
            >
              {funnelExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              <span>{funnelExpanded ? 'Hide' : 'Show'}</span>
            </button>
          </div>

          {funnelExpanded && (
            <div className="adm-funnel-list">
              {funnelDropoff.map((step) => {
                const isWorst = biggestDrop?.key === step.key;
                const widthPct = Math.max(0, Math.min(100, step.percentOfTotal));
                return (
                  <div key={step.key} className={`adm-funnel-row ${isWorst ? 'is-worst' : ''}`}>
                    <div className="adm-funnel-row-top">
                      <span>{step.label}</span>
                      <strong>
                        {step.count}{' '}
                        <span className="adm-funnel-pct">({step.percentOfTotal}%)</span>
                      </strong>
                    </div>
                    <div className="adm-funnel-track">
                      <div className="adm-funnel-fill" style={{ width: `${widthPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* RECENT WHATSAPP LEADS */}
      <section className="adm-card" aria-label="Recent WhatsApp leads">
        <div className="adm-card-head">
          <div>
            <h2 className="adm-card-title">Recent WhatsApp Leads</h2>
            <p className="adm-card-sub">Tap to see what they asked for, or message directly</p>
          </div>
          {hotLeads.length > 0 && (
            <button
              type="button"
              className="adm-btn adm-btn--ghost adm-btn--sm"
              onClick={() => onJumpToUsers('leads')}
            >
              <span>See all</span>
              <ArrowUpRight size={14} />
            </button>
          )}
        </div>

        {hotLeads.length === 0 ? (
          <div className="adm-empty">
            <Sparkles size={18} />
            <p>No leads yet. Anyone who saves their WhatsApp shows up right here.</p>
          </div>
        ) : (
          <div className="adm-list">
            {hotLeads.slice(0, 5).map((s) => {
              const person = getPersonDisplay(s);
              const waHref = buildWhatsAppHref(
                s.notifContact,
                s.visitorCountry,
                `Hello ${s.ownerName || ''}, this is ${engineerLabel} from Aliax Services following up on ${s.projectTitle || 'your project'} (#${s.referenceCode}).`
              );
              return (
                <div
                  key={s.id}
                  className="adm-person-card"
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenSession(s.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenSession(s.id);
                    }
                  }}
                >
                  <div className="adm-person-top">
                    <div className="adm-avatar">{person.initials}</div>
                    <div className="adm-person-id">
                      <div className="adm-person-name">{person.title}</div>
                      <div className="adm-person-meta">
                        {getTrackLabel(s)} · {formatTimeAgo(s.updatedAt || s.createdAt)}
                      </div>
                    </div>
                  </div>

                  {person.ideaPreview && (
                    <p className="adm-person-idea">{person.ideaPreview}</p>
                  )}

                  <div className="adm-person-bottom">
                    <span className="adm-person-phone adm-mono">
                      {s.notifDisplay || s.notifContact || `#${s.referenceCode}`}
                    </span>
                    <div className="adm-person-actions" onClick={(e) => e.stopPropagation()}>
                      {waHref && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="adm-btn adm-btn--emerald adm-btn--sm"
                        >
                          <MessageSquare size={13} />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
