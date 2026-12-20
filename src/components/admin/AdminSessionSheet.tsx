import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Layers,
  Loader2,
  MessageSquare,
  Trash2,
  X,
} from 'lucide-react';
import type { AdminFlag, TelemetryEventDTO } from '../../types';
import { formatMoney } from '../../lib/stage4Pricing';
import {
  ADMIN_FLAG_OPTIONS,
  buildWhatsAppHref,
  formatDwellSeconds,
  formatEventDelta,
  formatFlagLabel,
  formatShortTime,
  getEventCategoryBucket,
  getFlagTone,
  getSessionAmountDisplay,
  getSessionStageBadge,
  getUserIdentity,
  humanizeAction,
  humanizeStep,
  matchesTimelineFilter,
  type AdminSessionDetailState,
  type BadgeTone,
  type InspectorTab,
  type TimelineFilter,
} from './adminUtils';

export interface AdminSessionSheetProps {
  selectedId: string | null;
  detail: AdminSessionDetailState | null;
  loading: boolean;
  error: string;
  passcode: string;
  leadEngineerName: string;
  inspectorTab: InspectorTab;
  onInspectorTabChange: (t: InspectorTab) => void;
  timelineFilter: TimelineFilter;
  onTimelineFilterChange: (f: TimelineFilter) => void;
  adminNotesDraft: string;
  onAdminNotesChange: (v: string) => void;
  savingManage: boolean;
  manageStatusMsg: string;
  manageStatusIsError: boolean;
  onSetFlag: (flag: AdminFlag) => void;
  onSaveNotes: () => void;
  engineerNotes: string;
  onEngineerNotesChange: (v: string) => void;
  generatingStage1: boolean;
  stage1StatusMsg: string;
  onApprovePayment: () => void;
  onGenerateStage1: () => void;
  onToggleStage1Publish: (published: boolean) => void;
  confirmDelete: boolean;
  deleting: boolean;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onClose: () => void;
}

const TIMELINE_FILTERS: Array<{ id: TimelineFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'steps', label: 'Steps' },
  { id: 'backoff', label: 'Back/Exit' },
  { id: 'audio_payment', label: 'Audio/Pay' },
  { id: 'scrolls', label: 'Scrolls' },
];

function getEventDotTone(ev: TelemetryEventDTO): BadgeTone {
  const bucket = getEventCategoryBucket(ev);
  if (bucket === 'backoff') return 'rose';
  if (bucket === 'audio_payment') return 'emerald';
  if (bucket === 'scrolls') return 'slate';
  return 'navy';
}

function formatOwnershipLabel(mode: string | null): string {
  if (mode === 'managed_business_ownership') return 'Managed Business';
  if (mode === 'direct_code_handover') return 'Direct Code Handover';
  return 'Not selected';
}

function formatProjectTypeLabel(type: string): string {
  if (type === 'mobile_app') return 'Mobile App';
  if (type === 'website') return 'Website / Web App';
  if (type === 'both') return 'Web + Mobile';
  return type.replace(/_/g, ' ');
}

export function AdminSessionSheet({
  selectedId,
  detail,
  loading,
  error,
  passcode,
  leadEngineerName,
  inspectorTab,
  onInspectorTabChange,
  timelineFilter,
  onTimelineFilterChange,
  adminNotesDraft,
  onAdminNotesChange,
  savingManage,
  manageStatusMsg,
  manageStatusIsError,
  onSetFlag,
  onSaveNotes,
  engineerNotes,
  onEngineerNotesChange,
  generatingStage1,
  stage1StatusMsg,
  onApprovePayment,
  onGenerateStage1,
  onToggleStage1Publish,
  confirmDelete,
  deleting,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
  onClose,
}: AdminSessionSheetProps) {
  useEffect(() => {
    if (!selectedId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedId, onClose]);

  const activeDetail = detail && detail.session.id === selectedId ? detail : null;

  const sortedTimelineEvents = useMemo(() => {
    if (!activeDetail) return [];
    const filtered = activeDetail.events.filter((ev) => matchesTimelineFilter(ev, timelineFilter));
    return [...filtered].sort((a, b) => {
      if (a.clientSeq && b.clientSeq && a.clientSeq !== b.clientSeq) {
        return a.clientSeq - b.clientSeq;
      }
      if (a.clientTs && b.clientTs && a.clientTs !== b.clientTs) {
        return a.clientTs - b.clientTs;
      }
      return a.id - b.id;
    });
  }, [activeDetail, timelineFilter]);

  if (!selectedId) return null;

  const session = activeDetail?.session ?? null;
  const identity = session ? getUserIdentity(session) : null;
  const stageBadge = session ? getSessionStageBadge(session) : null;
  const flagLabel = session ? formatFlagLabel(session.adminFlag) : '';
  const amountDisplay = session ? getSessionAmountDisplay(session) : '';
  const engineerLabel = leadEngineerName || 'Victor';

  const waHref = session
    ? buildWhatsAppHref(
        session.notifContact,
        session.visitorCountry,
        `Hello ${session.ownerName || ''}, this is ${engineerLabel} from Aliax Services following up on ${session.projectTitle || 'your project'} (#${session.referenceCode}).`
      )
    : '';

  const proofHref =
    session && session.proofUrl
      ? `${session.proofUrl}${session.proofUrl.includes('?') ? '&' : '?'}passcode=${encodeURIComponent(passcode)}`
      : '';

  const canApprovePayment =
    session !== null &&
    session.paymentStatus !== 'paid' &&
    (Boolean(session.proofUrl) || session.paymentStatus === 'proof_uploaded' || session.paymentStatus === 'pending_transfer');

  const isUrgentTimeline = session
    ? /as soon as possible|urgent|immediately|this week/i.test(session.launchTimeline || '')
    : false;

  const summary = activeDetail?.forensicSummary ?? null;

  return (
    <div
      className="adm-sheet-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="adm-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={identity ? `Session inspector for ${identity.primary}` : 'Session inspector'}
      >
        <div className="adm-sheet-handle" aria-hidden="true" />

        {/* Sticky Header */}
        <header className="adm-sheet-header">
          <div className="adm-sheet-head-top">
            <div style={{ minWidth: 0, flex: '1 1 auto' }}>
              {session && identity ? (
                <>
                  <h2 className="adm-sheet-title">
                    {identity.primary}{' '}
                    <span className="adm-mono" style={{ fontSize: 13, color: 'var(--adm-muted)', fontWeight: 700 }}>
                      #{session.referenceCode}
                    </span>
                  </h2>
                  <p className="adm-sheet-sub adm-truncate">
                    {session.visitorCountry || 'NG'} ·{' '}
                    {session.notifDisplay || session.notifContact || 'No contact yet'}
                  </p>
                </>
              ) : (
                <>
                  <h2 className="adm-sheet-title">Session Inspector</h2>
                  <p className="adm-sheet-sub">Loading session dossier &amp; telemetry…</p>
                </>
              )}
            </div>

            <div className="adm-sheet-actions">
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="adm-btn adm-btn--emerald adm-btn--sm adm-desktop-only"
                >
                  <MessageSquare size={14} />
                  <span>WhatsApp</span>
                </a>
              )}

              {session && (
                confirmDelete ? (
                  <>
                    <button
                      id="admin-confirm-delete-session-btn"
                      type="button"
                      className="adm-btn adm-btn--danger adm-btn--sm"
                      disabled={deleting}
                      onClick={onConfirmDelete}
                    >
                      <Trash2 size={13} />
                      <span>{deleting ? 'Deleting…' : 'Confirm'}</span>
                    </button>
                    <button
                      type="button"
                      className="adm-btn adm-btn--outline adm-btn--sm"
                      disabled={deleting}
                      onClick={onCancelDelete}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    id="admin-delete-session-btn"
                    type="button"
                    className="adm-btn adm-btn--danger-outline adm-btn--sm"
                    onClick={onRequestDelete}
                    aria-label="Delete session"
                  >
                    <Trash2 size={14} />
                    <span className="adm-desktop-only">Delete</span>
                  </button>
                )
              )}

              <button
                type="button"
                className="adm-icon-btn"
                onClick={onClose}
                aria-label="Close session inspector"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* 3-Tab Segmented Switcher */}
          <div className="adm-sheet-subtabs" role="tablist" aria-label="Inspector sections">
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'dossier'}
              className={`adm-sheet-subtab ${inspectorTab === 'dossier' ? 'is-active' : ''}`}
              onClick={() => onInspectorTabChange('dossier')}
            >
              Dossier
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'chat'}
              className={`adm-sheet-subtab ${inspectorTab === 'chat' ? 'is-active' : ''}`}
              onClick={() => onInspectorTabChange('chat')}
            >
              Chat{activeDetail ? ` (${activeDetail.messages.length})` : ''}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'timeline'}
              className={`adm-sheet-subtab ${inspectorTab === 'timeline' ? 'is-active' : ''}`}
              onClick={() => onInspectorTabChange('timeline')}
            >
              Timeline{activeDetail ? ` (${activeDetail.events.length})` : ''}
            </button>
          </div>
        </header>

        {/* Scrollable Sheet Body */}
        <div className="adm-sheet-body">
          {error && (
            <div className="adm-banner adm-banner--err" role="alert">
              <span>{error}</span>
              <button type="button" className="adm-banner-close" onClick={onClose} aria-label="Close">
                ×
              </button>
            </div>
          )}

          {loading && !activeDetail ? (
            <div className="adm-loading">
              <Loader2 size={18} className="adm-spin" />
              <span>Loading forensic telemetry &amp; dossier…</span>
            </div>
          ) : activeDetail && session ? (
            <>
              {/* DOSSIER TAB */}
              {inspectorTab === 'dossier' && (
                <>
                  {/* Status Pills + Flags + Admin Notes */}
                  <section className="adm-card">
                    <div className="adm-inline-row" style={{ marginBottom: 10 }}>
                      {stageBadge && (
                        <span className={`adm-badge adm-badge--${stageBadge.tone}`}>
                          {stageBadge.label}
                        </span>
                      )}
                      {flagLabel && (
                        <span className={`adm-badge adm-badge--${getFlagTone(session.adminFlag)}`}>
                          {flagLabel}
                        </span>
                      )}
                      <span className="adm-badge adm-badge--slate">
                        {formatProjectTypeLabel(session.projectType)}
                      </span>
                    </div>

                    <div className="adm-label" style={{ marginBottom: 6 }}>
                      Lead Flag
                    </div>
                    <div className="adm-flag-grid" style={{ marginBottom: 12 }}>
                      {ADMIN_FLAG_OPTIONS.map((opt) => (
                        <button
                          key={opt.value || 'none'}
                          type="button"
                          disabled={savingManage}
                          className={`adm-flag-btn ${(session.adminFlag || '') === opt.value ? 'is-active' : ''}`}
                          onClick={() => onSetFlag(opt.value)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="adm-field">
                      <label htmlFor="admin-session-notes-input" className="adm-label">
                        Internal Admin Notes
                      </label>
                      <textarea
                        id="admin-session-notes-input"
                        className="adm-textarea"
                        rows={2}
                        style={{ minHeight: 72 }}
                        placeholder="e.g. called on WhatsApp, promised transfer Friday…"
                        value={adminNotesDraft}
                        onChange={(e) => onAdminNotesChange(e.target.value)}
                      />
                    </div>
                    <div className="adm-inline-row" style={{ marginTop: 8, justifyContent: 'space-between' }}>
                      <button
                        type="button"
                        className="adm-btn adm-btn--primary adm-btn--sm"
                        disabled={savingManage}
                        onClick={onSaveNotes}
                      >
                        {savingManage ? 'Saving…' : 'Save Note'}
                      </button>
                      {manageStatusMsg && (
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: manageStatusIsError ? 'var(--adm-rose)' : 'var(--adm-emerald)',
                          }}
                        >
                          {manageStatusMsg}
                        </span>
                      )}
                    </div>
                  </section>

                  {/* Key-Value Dossier Grid */}
                  <section className="adm-card">
                    <div className="adm-card-head" style={{ marginBottom: 10 }}>
                      <div>
                        <h3 className="adm-card-title">Client &amp; Project Dossier</h3>
                        <p className="adm-card-sub">
                          Step: {humanizeStep(session.maxVisitedStep || session.funnelStep)} ·{' '}
                          {session.readinessPercent}% ready
                        </p>
                      </div>
                    </div>

                    <div className="adm-kv-grid">
                      <div className="adm-kv">
                        <div className="adm-kv-label">Project</div>
                        <div className="adm-kv-val">{session.projectTitle || 'Untitled Project'}</div>
                      </div>
                      <div className="adm-kv">
                        <div className="adm-kv-label">Platform</div>
                        <div className="adm-kv-val">{formatProjectTypeLabel(session.projectType)}</div>
                      </div>
                      <div className="adm-kv">
                        <div className="adm-kv-label">Ownership</div>
                        <div className="adm-kv-val">{formatOwnershipLabel(session.ownershipMode)}</div>
                      </div>
                      <div className="adm-kv">
                        <div className="adm-kv-label">Contact ({session.notifMethod || 'whatsapp'})</div>
                        <div className="adm-kv-val adm-mono">
                          {session.notifDisplay || session.notifContact || 'Pending'}
                        </div>
                      </div>
                      <div className="adm-kv">
                        <div className="adm-kv-label">Timeline</div>
                        <div
                          className="adm-kv-val"
                          style={isUrgentTimeline ? { color: '#92400e' } : undefined}
                        >
                          {session.launchTimeline || 'Not selected'}
                        </div>
                      </div>
                      <div className="adm-kv">
                        <div className="adm-kv-label">Budget</div>
                        <div
                          className="adm-kv-val"
                          style={session.budgetRange ? { color: 'var(--adm-emerald)' } : undefined}
                        >
                          {session.budgetRange || 'Not selected'}
                        </div>
                      </div>
                      <div className="adm-kv">
                        <div className="adm-kv-label">Device</div>
                        <div className="adm-kv-val">{session.deviceSummary || 'Unknown'}</div>
                      </div>
                      <div className="adm-kv">
                        <div className="adm-kv-label">Referrer</div>
                        <div className="adm-kv-val">{session.referrerSource || 'direct'}</div>
                      </div>
                      <div className="adm-kv">
                        <div className="adm-kv-label">Audio Progress</div>
                        <div className="adm-kv-val adm-mono">
                          {summary ? `${summary.maxAudioProgress}%` : session.audioQualified ? '100%' : '0%'}
                        </div>
                      </div>
                      <div className="adm-kv">
                        <div className="adm-kv-label">Scroll Depth</div>
                        <div className="adm-kv-val adm-mono">
                          {summary ? `${summary.maxScrollDepth}%` : '0%'}
                        </div>
                      </div>
                      <div className="adm-kv">
                        <div className="adm-kv-label">Owner</div>
                        <div className="adm-kv-val">{session.ownerName || 'Not entered'}</div>
                      </div>
                      <div className="adm-kv">
                        <div className="adm-kv-label">Fee ({session.paymentStatus})</div>
                        <div className="adm-kv-val adm-mono">{amountDisplay}</div>
                      </div>
                    </div>
                  </section>

                  {/* Payments, Transactions & Receipt Proof */}
                  {(activeDetail.transactions.length > 0 || proofHref || canApprovePayment) && (
                    <section className="adm-card">
                      <div className="adm-card-head" style={{ marginBottom: 10 }}>
                        <div>
                          <h3 className="adm-card-title">Payments &amp; Transfer Proof</h3>
                          <p className="adm-card-sub">
                            {activeDetail.transactions.length} transaction
                            {activeDetail.transactions.length === 1 ? '' : 's'} recorded
                          </p>
                        </div>
                        <span
                          className={`adm-badge adm-badge--${
                            session.paymentStatus === 'paid'
                              ? 'emerald'
                              : session.paymentStatus === 'proof_uploaded' ||
                                  session.paymentStatus === 'pending_transfer'
                                ? 'amber'
                                : 'slate'
                          }`}
                        >
                          {session.paymentStatus}
                        </span>
                      </div>

                      {activeDetail.transactions.length > 0 && (
                        <div className="adm-list" style={{ marginBottom: proofHref || canApprovePayment ? 12 : 0 }}>
                          {activeDetail.transactions.map((tx) => {
                            const isSuccess = tx.status === 'success' || tx.status === 'paid';
                            const isFailed = tx.status === 'failed';
                            const txCurrency = (tx.currency || session.paymentCurrency || 'NGN').toUpperCase();
                            const txTone: BadgeTone = isSuccess ? 'emerald' : isFailed ? 'rose' : 'amber';
                            return (
                              <div key={tx.id} className="adm-tx-card">
                                <div className="adm-inline-row" style={{ justifyContent: 'space-between' }}>
                                  <span className="adm-mono" style={{ fontSize: 12.5, fontWeight: 700, wordBreak: 'break-all' }}>
                                    {tx.reference}
                                  </span>
                                  <span className={`adm-badge adm-badge--${txTone}`}>{tx.status}</span>
                                </div>
                                <div className="adm-inline-row" style={{ justifyContent: 'space-between', fontSize: 12.5, color: 'var(--adm-muted)' }}>
                                  <span>{tx.channel}</span>
                                  <strong className="adm-mono" style={{ color: 'var(--adm-text)' }}>
                                    {formatMoney(Number(tx.amount_ngn || 0), txCurrency)}
                                  </strong>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {proofHref && (
                        <div
                          style={{
                            padding: 12,
                            borderRadius: 12,
                            background: 'var(--adm-amber-soft)',
                            border: '1px solid var(--adm-amber-border)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 10,
                            marginBottom: canApprovePayment ? 10 : 0,
                          }}
                        >
                          <div className="adm-inline-row" style={{ justifyContent: 'space-between' }}>
                            <strong style={{ fontSize: 13, color: '#92400e' }}>Uploaded Transfer Proof</strong>
                            <a
                              href={proofHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="adm-btn adm-btn--outline adm-btn--sm"
                            >
                              <ExternalLink size={13} />
                              <span>Open Full</span>
                            </a>
                          </div>
                          <a href={proofHref} target="_blank" rel="noopener noreferrer">
                            <img
                              src={proofHref}
                              alt={`Transfer receipt proof for ${session.referenceCode}`}
                              className="adm-proof-img"
                              loading="lazy"
                            />
                          </a>
                        </div>
                      )}

                      {canApprovePayment && (
                        <button
                          id="admin-approve-payment-btn"
                          type="button"
                          className="adm-btn adm-btn--emerald adm-btn--full"
                          onClick={onApprovePayment}
                        >
                          <CheckCircle2 size={16} />
                          <span>Approve {amountDisplay} Payment</span>
                        </button>
                      )}
                    </section>
                  )}

                  {/* Stage-1 Prototype Builder */}
                  <section className="adm-card">
                    <div className="adm-card-head" style={{ marginBottom: 10 }}>
                      <div>
                        <h3 className="adm-card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Layers size={16} color="var(--adm-emerald)" />
                          <span>Stage-1 Prototype Builder</span>
                        </h3>
                        <p className="adm-card-sub">
                          Generate and publish a working multi-screen sample at{' '}
                          <span className="adm-mono">/stage1/{session.slug}</span>
                        </p>
                      </div>
                      {session.hasStage1Prototype && (
                        <span className={`adm-badge adm-badge--${session.stage1Published ? 'emerald' : 'amber'}`}>
                          {session.stage1Published ? 'Live' : 'Draft'}
                        </span>
                      )}
                    </div>

                    <div className="adm-field" style={{ marginBottom: 10 }}>
                      <label htmlFor="stage1-notes-input" className="adm-label">
                        Engineer Instructions (optional)
                      </label>
                      <textarea
                        id="stage1-notes-input"
                        rows={2}
                        className="adm-textarea"
                        style={{ minHeight: 72 }}
                        placeholder="e.g. include 5 interactive UTME math questions + live grading + Admin table"
                        value={engineerNotes}
                        onChange={(e) => onEngineerNotesChange(e.target.value)}
                      />
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <button
                        id="generate-stage1-btn"
                        type="button"
                        className="adm-btn adm-btn--emerald adm-btn--full"
                        disabled={generatingStage1}
                        onClick={onGenerateStage1}
                      >
                        {generatingStage1 ? (
                          <>
                            <Loader2 size={15} className="adm-spin" />
                            <span>Generating Multi-Screen Build…</span>
                          </>
                        ) : (
                          <>
                            <Layers size={15} />
                            <span>Generate &amp; Publish Stage-1 Prototype</span>
                          </>
                        )}
                      </button>

                      {session.hasStage1Prototype && !generatingStage1 && (
                        <div className="adm-inline-row">
                          <Link
                            id="admin-open-stage1-link"
                            to={`/stage1/${session.slug}`}
                            className="adm-btn adm-btn--primary adm-btn--sm"
                            style={{ flex: '1 1 auto' }}
                          >
                            <ExternalLink size={14} />
                            <span>View /stage1/{session.slug}</span>
                          </Link>
                          <button
                            type="button"
                            className="adm-btn adm-btn--outline adm-btn--sm"
                            onClick={() => onToggleStage1Publish(!session.stage1Published)}
                          >
                            {session.stage1Published ? 'Unpublish' : 'Publish'}
                          </button>
                        </div>
                      )}
                    </div>

                    {stage1StatusMsg && (
                      <p style={{ margin: '10px 0 0', fontSize: 12.5, fontWeight: 700, color: 'var(--adm-emerald)' }}>
                        {stage1StatusMsg}
                      </p>
                    )}
                  </section>
                </>
              )}

              {/* CHAT TAB */}
              {inspectorTab === 'chat' && (
                <section className="adm-card" style={{ background: '#f0f5f2', borderColor: 'var(--adm-border)' }}>
                  <div className="adm-card-head" style={{ marginBottom: 12 }}>
                    <div>
                      <h3 className="adm-card-title">Scoping Transcript</h3>
                      <p className="adm-card-sub">
                        {activeDetail.messages.length} message{activeDetail.messages.length === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>

                  {activeDetail.messages.length === 0 ? (
                    <div className="adm-empty">
                      <strong>No scoping messages yet</strong>
                      <span>This visitor hasn&apos;t sent any AI scoping replies.</span>
                    </div>
                  ) : (
                    <div className="adm-chat-list">
                      {activeDetail.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`adm-bubble ${m.role === 'user' ? 'adm-bubble--user' : 'adm-bubble--assistant'}`}
                        >
                          <div>{m.content}</div>
                          {m.role === 'assistant' &&
                            Array.isArray(m.suggestedReplies) &&
                            m.suggestedReplies.length > 0 && (
                              <div className="adm-chip-preview">
                                {m.suggestedReplies.map((reply, idx) => (
                                  <span key={`${m.id}-${idx}`}>{reply}</span>
                                ))}
                              </div>
                            )}
                          <div className="adm-bubble-meta">
                            <span>{m.role === 'user' ? 'Client' : 'Architect'}</span>
                            <span>·</span>
                            <span>{formatShortTime(0, m.createdAt)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* TIMELINE TAB */}
              {inspectorTab === 'timeline' && (
                <>
                  {summary && (
                    <>
                      <div className="adm-diag-grid">
                        <div className="adm-diag-card">
                          <div className="adm-kv-label">Furthest Peak</div>
                          <div className="adm-kv-val">{humanizeStep(summary.furthestStep)}</div>
                        </div>
                        <div className="adm-diag-card">
                          <div className="adm-kv-label">Last Action</div>
                          <div className="adm-kv-val">{humanizeAction(summary.lastActionName)}</div>
                        </div>
                        <div className="adm-diag-card">
                          <div className="adm-kv-label">Total Events</div>
                          <div className="adm-kv-val adm-mono">{summary.totalEvents}</div>
                        </div>
                        <div className="adm-diag-card">
                          <div className="adm-kv-label">Max Scroll / Audio</div>
                          <div className="adm-kv-val adm-mono">
                            {summary.maxScrollDepth}% / {summary.maxAudioProgress}%
                          </div>
                        </div>
                      </div>

                      <div className="adm-inline-row" style={{ gap: 6 }}>
                        <span className="adm-badge adm-badge--slate">
                          Dwell: {formatDwellSeconds(summary.durationSeconds)}
                        </span>
                        <span className={`adm-badge adm-badge--${summary.hardwareBackCount > 0 ? 'amber' : 'slate'}`}>
                          HW Back: {summary.hardwareBackCount}
                        </span>
                        <span className={`adm-badge adm-badge--${summary.uiBackCount > 0 ? 'amber' : 'slate'}`}>
                          UI Back: {summary.uiBackCount}
                        </span>
                        <span className="adm-badge adm-badge--slate">
                          Tab Hidden: {summary.tabHiddenCount}x
                        </span>
                      </div>
                    </>
                  )}

                  <div className="adm-chip-row" role="tablist" aria-label="Filter timeline events">
                    {TIMELINE_FILTERS.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        role="tab"
                        aria-selected={timelineFilter === chip.id}
                        className={`adm-chip ${timelineFilter === chip.id ? 'is-active' : ''}`}
                        onClick={() => onTimelineFilterChange(chip.id)}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>

                  {sortedTimelineEvents.length === 0 ? (
                    <div className="adm-empty">
                      <strong>No events match this filter</strong>
                      <span>Try switching to All to view the full telemetry trail.</span>
                    </div>
                  ) : (
                    <div className="adm-timeline">
                      {sortedTimelineEvents.map((ev, idx) => {
                        const prevTs = idx > 0 ? sortedTimelineEvents[idx - 1].clientTs : null;
                        const delta = formatEventDelta(ev.clientTs, prevTs);
                        const dotTone = getEventDotTone(ev);
                        const metaObj =
                          ev.meta && typeof ev.meta === 'object' && !Array.isArray(ev.meta)
                            ? ev.meta
                            : {};
                        const metaEntries = Object.entries(metaObj).filter(
                          ([, val]) => val !== undefined && val !== null && val !== ''
                        );
                        return (
                          <div key={`${ev.id}-${ev.eventId}`} className="adm-tl-item">
                            <span className={`adm-tl-dot adm-tl-dot--${dotTone}`} aria-hidden="true" />
                            <div className="adm-tl-body">
                              <div className="adm-tl-head">
                                <span className="adm-tl-action">
                                  <span className="adm-mono" style={{ fontSize: 11, color: 'var(--adm-muted)', marginRight: 5 }}>
                                    #{ev.clientSeq || idx + 1}
                                  </span>
                                  {humanizeAction(ev.actionName)}
                                </span>
                                <span className="adm-tl-time adm-mono">
                                  <Clock size={10} />
                                  {formatShortTime(ev.clientTs, ev.createdAt)}
                                  {delta && <span className="adm-tl-delta">{delta}</span>}
                                </span>
                              </div>
                              {(ev.step || metaEntries.length > 0) && (
                                <div className="adm-tl-meta">
                                  {ev.step && (
                                    <span className="adm-badge adm-badge--slate" style={{ marginRight: 6, marginTop: 3 }}>
                                      {humanizeStep(ev.step)}
                                    </span>
                                  )}
                                  {metaEntries.map(([k, v]) => (
                                    <span key={k} style={{ display: 'inline-block', marginRight: 8, marginTop: 3 }}>
                                      <strong style={{ color: 'var(--adm-text-2)' }}>{k}:</strong>{' '}
                                      {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </>
          ) : null}
        </div>

        {/* Sticky Bottom Footer (Mobile) */}
        <footer className="adm-sheet-footer adm-mobile-only">
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="adm-btn adm-btn--emerald"
              style={{ flex: '1 1 auto' }}
            >
              <MessageSquare size={16} />
              <span>WhatsApp</span>
            </a>
          )}
          <button
            type="button"
            className="adm-btn adm-btn--outline"
            style={waHref ? undefined : { width: '100%' }}
            onClick={onClose}
          >
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}
