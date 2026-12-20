import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Flame,
  Inbox,
  MessageSquare,
  Receipt,
  Sparkles,
} from 'lucide-react';
import type { FunnelDropoffStep, ProjectSessionDTO } from '../../types';
import {
  buildWhatsAppHref,
  formatTimeAgo,
  getSessionAmountDisplay,
  getUserIdentity,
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

  const biggestBottleneck = useMemo(() => {
    if (funnelDropoff.length === 0) return null;
    let worst: FunnelDropoffStep | null = null;
    for (const step of funnelDropoff) {
      if (step.dropFromPrev > 0 && (!worst || step.dropFromPrev > worst.dropFromPrev)) {
        worst = step;
      }
    }
    return worst;
  }, [funnelDropoff]);

  const engineerLabel = leadEngineerName || 'Victor';

  return (
    <div className="adm-section-stack">
      {/* KPI GRID */}
      {metrics ? (
        <section className="adm-kpi-grid" aria-label="Key metrics">
          <div className="adm-kpi adm-kpi--hero">
            <div className="adm-kpi-label">Confirmed Revenue</div>
            <div className="adm-kpi-value">₦{Number(metrics.revenueNgn || 0).toLocaleString()}</div>
            <div className="adm-kpi-meta">
              {metrics.paidCount} paid · {metrics.proofsUploaded} pending receipt
              {metrics.proofsUploaded === 1 ? '' : 's'}
            </div>
          </div>

          <button
            type="button"
            className="adm-kpi"
            onClick={() => onJumpToUsers('all')}
            style={{ textAlign: 'left', cursor: 'pointer' }}
          >
            <div className="adm-kpi-label">Total Sessions</div>
            <div className="adm-kpi-value">{metrics.totalSessions}</div>
            <div className="adm-kpi-meta">Tap to browse all</div>
          </button>

          <button
            type="button"
            className="adm-kpi"
            onClick={() => onJumpToUsers('all')}
            style={{ textAlign: 'left', cursor: 'pointer' }}
          >
            <div className="adm-kpi-label">Previews Built</div>
            <div className="adm-kpi-value">{metrics.previewsGenerated}</div>
            <div className="adm-kpi-meta">
              {metrics.totalSessions > 0
                ? `${Math.round((metrics.previewsGenerated / metrics.totalSessions) * 100)}% of sessions`
                : 'Live blueprint rate'}
            </div>
          </button>

          <button
            type="button"
            className="adm-kpi"
            onClick={() => onJumpToUsers('leads')}
            style={{ textAlign: 'left', cursor: 'pointer' }}
          >
            <div className="adm-kpi-label">Contacts Saved</div>
            <div className="adm-kpi-value">{metrics.contactsCaptured}</div>
            <div className="adm-kpi-meta">Step 3+ captured</div>
          </button>

          <button
            type="button"
            className="adm-kpi"
            onClick={() => onJumpToUsers('paid')}
            style={{ textAlign: 'left', cursor: 'pointer' }}
          >
            <div className="adm-kpi-label">Paid / Receipts</div>
            <div className="adm-kpi-value">
              {metrics.paidCount}{' '}
              <span style={{ fontSize: 13, fontWeight: 600, opacity: 0.72 }}>
                ({metrics.proofsUploaded})
              </span>
            </div>
            <div className="adm-kpi-meta">
              {metrics.proofsUploaded > 0 ? `${metrics.proofsUploaded} awaiting approval` : 'All clear'}
            </div>
          </button>
        </section>
      ) : (
        <div className="adm-card">
          <div className="adm-loading">
            <span className="adm-spin" />
            <span>Loading live metrics…</span>
          </div>
        </div>
      )}

      {/* FUNNEL DROP-OFF */}
      {funnelDropoff.length > 0 && (
        <section className="adm-card" aria-label="Funnel Drop-Off Overview">
          <div className="adm-card-head">
            <div>
              <h2 className="adm-card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Activity size={16} />
                <span>Funnel Drop-Off</span>
              </h2>
              {biggestBottleneck && (
                <div style={{ marginTop: 6 }}>
                  <span className="adm-bottleneck-chip">
                    #1 Bottleneck: {biggestBottleneck.label} (-{biggestBottleneck.dropFromPrev})
                  </span>
                </div>
              )}
            </div>
            <button
              type="button"
              className="adm-btn adm-btn--outline adm-btn--sm"
              onClick={() => setFunnelExpanded((v) => !v)}
            >
              {funnelExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              <span>{funnelExpanded ? 'Hide' : 'Show'}</span>
            </button>
          </div>

          {funnelExpanded && (
            <div className="adm-funnel-list">
              {funnelDropoff.map((step) => {
                const isBottleneck = biggestBottleneck?.key === step.key;
                const widthPct = Math.max(0, Math.min(100, step.percentOfTotal));
                return (
                  <div
                    key={step.key}
                    className={`adm-funnel-row ${isBottleneck ? 'is-bottleneck' : ''}`}
                  >
                    <div className="adm-funnel-row-top">
                      <span>{step.label}</span>
                      <strong>
                        {step.count}{' '}
                        <span style={{ fontWeight: 500, opacity: 0.72 }}>({step.percentOfTotal}%)</span>
                      </strong>
                    </div>
                    <div className="adm-funnel-track">
                      <div className="adm-funnel-fill" style={{ width: `${widthPct}%` }} />
                    </div>
                    {step.dropFromPrev > 0 && (
                      <div className="adm-user-meta" style={{ marginTop: 4 }}>
                        -{step.dropFromPrev} drop from previous step
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* NEEDS ATTENTION: PENDING PROOFS */}
      {pendingProofs.length > 0 && (
        <section className="adm-card" aria-label="Pending receipt proofs">
          <div className="adm-card-head">
            <div>
              <h2 className="adm-card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Receipt size={16} />
                <span>Pending Proofs ({pendingProofs.length})</span>
              </h2>
              <p className="adm-card-sub">Transfer receipts waiting for verification</p>
            </div>
            <button
              type="button"
              className="adm-btn adm-btn--outline adm-btn--sm"
              onClick={() => onJumpToUsers('paid')}
            >
              View all
              <ArrowUpRight size={13} />
            </button>
          </div>

          <div className="adm-user-list">
            {pendingProofs.slice(0, 4).map((s) => {
              const identity = getUserIdentity(s);
              const waHref = buildWhatsAppHref(
                s.notifContact,
                s.visitorCountry,
                `Hello ${s.ownerName || ''}, this is ${engineerLabel} from Aliax Services checking your transfer receipt for ${s.projectTitle || 'your project'} (#${s.referenceCode}).`
              );
              return (
                <div
                  key={s.id}
                  className="adm-user-card"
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
                  <div className="adm-user-top">
                    <div className="adm-avatar">{identity.initials}</div>
                    <div className="adm-user-id">
                      <div className="adm-user-name">{identity.primary}</div>
                      <div className="adm-user-meta">
                        #{s.referenceCode} · {formatTimeAgo(s.updatedAt || s.createdAt)}
                      </div>
                    </div>
                    <span className="adm-badge adm-badge--amber">Proof</span>
                  </div>

                  <div className="adm-user-bottom">
                    <strong className="adm-mono">{getSessionAmountDisplay(s)}</strong>
                    <div className="adm-user-actions" onClick={(e) => e.stopPropagation()}>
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
                      <button
                        type="button"
                        className="adm-btn adm-btn--emerald adm-btn--sm"
                        onClick={() => onOpenSession(s.id)}
                      >
                        Review
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* NEEDS ATTENTION: HOT LEADS / RECENT CONTACTS */}
      <section className="adm-card" aria-label="Hot leads and recent contacts">
        <div className="adm-card-head">
          <div>
            <h2 className="adm-card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Flame size={16} />
              <span>Hot Leads &amp; Contacts</span>
            </h2>
            <p className="adm-card-sub">Ready for quick follow-up on WhatsApp</p>
          </div>
          <button
            type="button"
            className="adm-btn adm-btn--outline adm-btn--sm"
            onClick={() => onJumpToUsers('leads')}
          >
            All leads
            <ArrowUpRight size={13} />
          </button>
        </div>

        {hotLeads.length === 0 ? (
          <div className="adm-empty">
            <Sparkles size={18} />
            <p>No active leads yet. New contacts appear here automatically.</p>
          </div>
        ) : (
          <div className="adm-user-list">
            {hotLeads.slice(0, 5).map((s) => {
              const identity = getUserIdentity(s);
              const waHref = buildWhatsAppHref(
                s.notifContact,
                s.visitorCountry,
                `Hello ${s.ownerName || ''}, this is ${engineerLabel} from Aliax Services following up on ${s.projectTitle || 'your project'} (#${s.referenceCode}).`
              );
              return (
                <div
                  key={s.id}
                  className="adm-user-card"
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
                  <div className="adm-user-top">
                    <div className="adm-avatar">{identity.initials}</div>
                    <div className="adm-user-id">
                      <div className="adm-user-name">{identity.primary}</div>
                      <div className="adm-user-meta">
                        {identity.secondary} · {formatTimeAgo(s.updatedAt || s.createdAt)}
                      </div>
                    </div>
                    <span className="adm-badge adm-badge--emerald">{s.readinessPercent}%</span>
                  </div>

                  <div className="adm-user-bottom">
                    <span className="adm-user-meta">
                      {s.budgetRange || s.launchTimeline || `#${s.referenceCode}`}
                    </span>
                    <div className="adm-user-actions" onClick={(e) => e.stopPropagation()}>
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
                      <button
                        type="button"
                        className="adm-btn adm-btn--outline adm-btn--sm"
                        onClick={() => onOpenSession(s.id)}
                      >
                        Open
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* EXIT QUESTIONS SHORTCUT */}
      {inquiryCount > 0 && (
        <section className="adm-card">
          <div className="adm-card-head" style={{ marginBottom: 0 }}>
            <div>
              <h2 className="adm-card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Inbox size={16} />
                <span>{inquiryCount} Exit Question{inquiryCount === 1 ? '' : 's'}</span>
              </h2>
              <p className="adm-card-sub">Visitors waiting for a reply before paying</p>
            </div>
            <button
              type="button"
              className="adm-btn adm-btn--primary adm-btn--sm"
              onClick={onJumpToInquiries}
            >
              Open Inbox
              <ArrowUpRight size={13} />
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
