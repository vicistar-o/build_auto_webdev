import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Layers,
  Loader2,
  MessageSquare,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { AdminFlag } from '../../types';
import { formatMoney } from '../../lib/stage4Pricing';
import {
  ADMIN_FLAG_OPTIONS,
  buildHumanStory,
  buildJourneyHeadline,
  buildMilestones,
  buildWhatsAppHref,
  extractGuidedBrief,
  formatDeviceAndSource,
  formatDwellSeconds,
  formatFlagLabel,
  formatShortTime,
  getFlagTone,
  getPersonDisplay,
  getPlainStageBadge,
  getSessionAmountDisplay,
  getTrackLabel,
  humanizeAction,
  humanizeStep,
  isAuditSession,
  type AdminSessionDetailState,
  type BadgeTone,
  type InspectorTab,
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

function formatOwnershipLabel(mode: string | null, isAudit: boolean): string {
  if (mode === 'managed_business_ownership') {
    return isAudit ? 'Handle & manage everything for them' : 'Build & manage everything for them';
  }
  if (mode === 'direct_code_handover') {
    return isAudit ? 'Finish & hand over source code' : 'Send files so they run it themselves';
  }
  return '';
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
  const [stage1Expanded, setStage1Expanded] = useState(false);
  const [showRawEvents, setShowRawEvents] = useState(false);

  useEffect(() => {
    if (!selectedId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedId, onClose]);

  const activeDetail = detail && detail.session.id === selectedId ? detail : null;
  const session = activeDetail?.session ?? null;

  const guidedBrief = useMemo(
    () => (activeDetail && session ? extractGuidedBrief(session, activeDetail.messages) : null),
    [activeDetail, session]
  );

  const milestones = useMemo(
    () => (activeDetail && session ? buildMilestones(session, activeDetail.events) : []),
    [activeDetail, session]
  );

  const { story, rawEvents } = useMemo(
    () => (activeDetail ? buildHumanStory(activeDetail.events) : { story: [], rawEvents: [] }),
    [activeDetail]
  );

  if (!selectedId) return null;

  const person = session ? getPersonDisplay(session) : null;
  const stageBadge = session ? getPlainStageBadge(session) : null;
  const flagLabel = session ? formatFlagLabel(session.adminFlag) : '';
  const amountDisplay = session ? getSessionAmountDisplay(session) : '';
  const isAudit = session ? isAuditSession(session) : false;
  const engineerLabel = leadEngineerName || 'Victor';
  const summary = activeDetail?.forensicSummary ?? null;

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
    (Boolean(session.proofUrl) ||
      session.paymentStatus === 'proof_uploaded' ||
      session.paymentStatus === 'pending_transfer');

  const showPaymentSection =
    session !== null &&
    (activeDetail?.transactions.length || 0) > 0 ||
    Boolean(proofHref) ||
    canApprovePayment ||
    session?.paymentStatus === 'paid';

  const stage1Open =
    stage1Expanded ||
    Boolean(session && (session.paymentStatus === 'paid' || session.paymentStatus === 'proof_uploaded' || session.hasStage1Prototype));

  const setupChoiceLabel = session ? formatOwnershipLabel(session.ownershipMode, isAudit) : '';
  const deviceLine = session ? formatDeviceAndSource(session) : '';

  const hasClientDetails = Boolean(
    session &&
      (session.notifDisplay ||
        session.notifContact ||
        session.ownerName ||
        setupChoiceLabel ||
        session.launchTimeline ||
        session.budgetRange ||
        deviceLine)
  );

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
        aria-label={person ? `${person.title} details` : 'Visitor details'}
      >
        <div className="adm-sheet-handle" aria-hidden="true" />

        {/* HEADER */}
        <header className="adm-sheet-header">
          <div className="adm-sheet-head-top">
            <div style={{ minWidth: 0, flex: '1 1 auto' }}>
              {session && person ? (
                <>
                  <h2 className="adm-sheet-title">{person.title}</h2>
                  <div className="adm-badge-row" style={{ marginTop: 6 }}>
                    <span className="adm-person-meta adm-mono">#{session.referenceCode}</span>
                    <span className={`adm-badge adm-badge--${isAudit ? 'navy' : 'slate'}`}>
                      {isAudit && <ShieldCheck size={11} />}
                      {getTrackLabel(session)}
                    </span>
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
                  </div>
                </>
              ) : (
                <>
                  <h2 className="adm-sheet-title">Loading…</h2>
                  <p className="adm-sheet-sub">Pulling visitor details</p>
                </>
              )}
            </div>

            <div className="adm-sheet-actions">
              {session &&
                (confirmDelete ? (
                  <>
                    <button
                      id="admin-confirm-delete-session-btn"
                      type="button"
                      className="adm-btn adm-btn--danger adm-btn--sm"
                      disabled={deleting}
                      onClick={onConfirmDelete}
                    >
                      <span>{deleting ? 'Deleting…' : 'Delete'}</span>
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
                    className="adm-icon-btn adm-icon-btn--quiet-danger"
                    onClick={onRequestDelete}
                    aria-label="Delete person"
                    title="Delete person"
                  >
                    <Trash2 size={16} />
                  </button>
                ))}

              <button
                type="button"
                className="adm-icon-btn"
                onClick={onClose}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* 2 CLEAN TABS: SUMMARY | JOURNEY */}
          <div className="adm-sheet-tabs" role="tablist" aria-label="Visitor sections">
            <button
              id="admin-tab-summary"
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'summary'}
              className={`adm-sheet-tab ${inspectorTab === 'summary' ? 'is-active' : ''}`}
              onClick={() => onInspectorTabChange('summary')}
            >
              Summary
            </button>
            <button
              id="admin-tab-journey"
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'journey'}
              className={`adm-sheet-tab ${inspectorTab === 'journey' ? 'is-active' : ''}`}
              onClick={() => onInspectorTabChange('journey')}
            >
              Journey
            </button>
          </div>
        </header>

        {/* BODY */}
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
              <span>Loading details…</span>
            </div>
          ) : activeDetail && session ? (
            <>
              {/* SUMMARY TAB */}
              {inspectorTab === 'summary' && (
                <>
                  {/* 1. PAYMENT / TRANSFER PROOF (ONLY WHEN RELEVANT) */}
                  {showPaymentSection && (
                    <section className="adm-card adm-card--accent">
                      <div className="adm-card-head" style={{ marginBottom: 10 }}>
                        <div>
                          <h3 className="adm-card-title">Payment</h3>
                          {amountDisplay && (
                            <p className="adm-card-sub adm-mono">{amountDisplay}</p>
                          )}
                        </div>
                        <span
                          className={`adm-badge adm-badge--${
                            session.paymentStatus === 'paid' ? 'emerald' : 'amber'
                          }`}
                        >
                          {session.paymentStatus === 'paid'
                            ? 'Paid'
                            : session.paymentStatus === 'proof_uploaded'
                              ? 'Receipt Waiting'
                              : 'Pending'}
                        </span>
                      </div>

                      {proofHref && (
                        <div className="adm-proof-box">
                          <div className="adm-proof-head">
                            <strong>Transfer Receipt</strong>
                            <a
                              href={proofHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="adm-btn adm-btn--outline adm-btn--sm"
                            >
                              <ExternalLink size={13} />
                              <span>Full Size</span>
                            </a>
                          </div>
                          <a href={proofHref} target="_blank" rel="noopener noreferrer">
                            <img
                              src={proofHref}
                              alt={`Transfer receipt for ${session.referenceCode}`}
                              className="adm-proof-img"
                              loading="lazy"
                            />
                          </a>
                        </div>
                      )}

                      {activeDetail.transactions.length > 0 && (
                        <div className="adm-tx-list">
                          {activeDetail.transactions.map((tx) => {
                            const txOk = tx.status === 'success' || tx.status === 'paid';
                            const txFail = tx.status === 'failed';
                            const txCurr = (tx.currency || session.paymentCurrency || 'NGN').toUpperCase();
                            const txTone: BadgeTone = txOk ? 'emerald' : txFail ? 'rose' : 'amber';
                            return (
                              <div key={tx.id} className="adm-tx-row">
                                <div>
                                  <div className="adm-tx-channel">{tx.channel}</div>
                                  <div className="adm-person-meta adm-mono">{tx.reference}</div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  <div className="adm-mono" style={{ fontWeight: 700, fontSize: 13 }}>
                                    {formatMoney(Number(tx.amount_ngn || 0), txCurr)}
                                  </div>
                                  <span className={`adm-badge adm-badge--${txTone}`}>
                                    {tx.status}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {canApprovePayment && (
                        <button
                          id="admin-approve-payment-btn"
                          type="button"
                          className="adm-btn adm-btn--emerald adm-btn--full"
                          style={{ marginTop: 10 }}
                          onClick={onApprovePayment}
                        >
                          <CheckCircle2 size={16} />
                          <span>Approve {amountDisplay || 'Payment'}</span>
                        </button>
                      )}
                    </section>
                  )}

                  {/* 2. WHAT THEY ASKED FOR */}
                  <section className="adm-card">
                    <div className="adm-card-head" style={{ marginBottom: 10 }}>
                      <h3 className="adm-card-title">What They Asked For</h3>
                    </div>

                    {guidedBrief && (guidedBrief.ideaText || guidedBrief.intent) ? (
                      <div className="adm-brief-block">
                        {guidedBrief.ideaText && (
                          <div className="adm-quote-box">{guidedBrief.ideaText}</div>
                        )}

                        <div className="adm-mini-grid">
                          {guidedBrief.intent && (
                            <div className="adm-mini-item">
                              <span className="adm-mini-label">Goal</span>
                              <span className="adm-mini-val">{guidedBrief.intent}</span>
                            </div>
                          )}
                          {guidedBrief.paymentOrHelp && (
                            <div className="adm-mini-item">
                              <span className="adm-mini-label">
                                {isAudit ? 'Help Needed' : 'Payments'}
                              </span>
                              <span className="adm-mini-val">{guidedBrief.paymentOrHelp}</span>
                            </div>
                          )}
                          {guidedBrief.chosenName && (
                            <div className="adm-mini-item">
                              <span className="adm-mini-label">Project Name</span>
                              <span className="adm-mini-val">{guidedBrief.chosenName}</span>
                            </div>
                          )}
                        </div>

                        {guidedBrief.extraNotes.length > 0 && (
                          <div className="adm-notes-added">
                            <span className="adm-mini-label">Extra Notes Added</span>
                            {guidedBrief.extraNotes.map((note, idx) => (
                              <div key={idx} className="adm-note-pill">
                                {note}
                              </div>
                            ))}
                          </div>
                        )}

                        {guidedBrief.modules.length > 0 && (
                          <div className="adm-features-wrap">
                            <span className="adm-mini-label">Planned Features</span>
                            <div className="adm-badge-row" style={{ marginTop: 6 }}>
                              {guidedBrief.modules.slice(0, 6).map((mod) => (
                                <span key={mod} className="adm-badge adm-badge--emerald">
                                  {mod}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="adm-muted-copy">
                        They haven&apos;t typed what they want yet — check the Journey tab to see where they stopped.
                      </p>
                    )}
                  </section>

                  {/* 3. CLIENT DETAILS (ONLY NON-EMPTY FIELDS) */}
                  {hasClientDetails && (
                    <section className="adm-card">
                      <div className="adm-card-head" style={{ marginBottom: 10 }}>
                        <h3 className="adm-card-title">Client Details</h3>
                      </div>

                      <div className="adm-detail-rows">
                        {(session.notifDisplay || session.notifContact) && (
                          <div className="adm-detail-row">
                            <span className="adm-detail-key">WhatsApp / Phone</span>
                            <span className="adm-detail-val adm-mono">
                              {waHref ? (
                                <a
                                  href={waHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="adm-inline-link"
                                >
                                  {session.notifDisplay || session.notifContact}
                                </a>
                              ) : (
                                session.notifDisplay || session.notifContact
                              )}
                            </span>
                          </div>
                        )}
                        {session.ownerName && (
                          <div className="adm-detail-row">
                            <span className="adm-detail-key">Name</span>
                            <span className="adm-detail-val">{session.ownerName}</span>
                          </div>
                        )}
                        {setupChoiceLabel && (
                          <div className="adm-detail-row">
                            <span className="adm-detail-key">Setup</span>
                            <span className="adm-detail-val">{setupChoiceLabel}</span>
                          </div>
                        )}
                        {session.launchTimeline && (
                          <div className="adm-detail-row">
                            <span className="adm-detail-key">Timeline</span>
                            <span className="adm-detail-val">{session.launchTimeline}</span>
                          </div>
                        )}
                        {session.budgetRange && (
                          <div className="adm-detail-row">
                            <span className="adm-detail-key">Budget</span>
                            <span className="adm-detail-val" style={{ color: 'var(--adm-emerald)', fontWeight: 700 }}>
                              {session.budgetRange}
                            </span>
                          </div>
                        )}
                      </div>

                      {deviceLine && <p className="adm-device-foot">{deviceLine}</p>}
                    </section>
                  )}

                  {/* 4. TAG & PRIVATE NOTE */}
                  <section className="adm-card">
                    <div className="adm-card-head" style={{ marginBottom: 10 }}>
                      <h3 className="adm-card-title">Tag &amp; Note</h3>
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

                    <textarea
                      id="admin-session-notes-input"
                      className="adm-textarea"
                      rows={2}
                      placeholder="Write a quick private note (e.g. chatted on WhatsApp, paying Friday)…"
                      value={adminNotesDraft}
                      onChange={(e) => onAdminNotesChange(e.target.value)}
                    />
                    <div className="adm-note-actions">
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
                          className={`adm-status-inline ${manageStatusIsError ? 'is-err' : 'is-ok'}`}
                        >
                          {manageStatusMsg}
                        </span>
                      )}
                    </div>
                  </section>

                  {/* 5. STAGE-1 WORKING SAMPLE (COLLAPSED BY DEFAULT FOR UNPAID) */}
                  <section className="adm-card">
                    <button
                      type="button"
                      className="adm-collapse-head"
                      onClick={() => setStage1Expanded((v) => !v)}
                      aria-expanded={stage1Open}
                    >
                      <span className="adm-collapse-title">
                        <Layers size={15} />
                        <span>Stage-1 Working Sample</span>
                        {session.hasStage1Prototype && (
                          <span
                            className={`adm-badge adm-badge--${session.stage1Published ? 'emerald' : 'amber'}`}
                          >
                            {session.stage1Published ? 'Live' : 'Draft'}
                          </span>
                        )}
                      </span>
                      {stage1Open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>

                    {stage1Open && (
                      <div className="adm-collapse-body">
                        <p className="adm-card-sub" style={{ marginBottom: 10 }}>
                          Builds a working sample link at{' '}
                          <span className="adm-mono">/stage1/{session.slug}</span>
                        </p>

                        <textarea
                          id="stage1-notes-input"
                          rows={2}
                          className="adm-textarea"
                          placeholder="Optional instructions for the sample build…"
                          value={engineerNotes}
                          onChange={(e) => onEngineerNotesChange(e.target.value)}
                        />

                        <button
                          id="generate-stage1-btn"
                          type="button"
                          className="adm-btn adm-btn--emerald adm-btn--full"
                          style={{ marginTop: 10 }}
                          disabled={generatingStage1}
                          onClick={onGenerateStage1}
                        >
                          {generatingStage1 ? (
                            <>
                              <Loader2 size={15} className="adm-spin" />
                              <span>Building Sample…</span>
                            </>
                          ) : (
                            <>
                              <Layers size={15} />
                              <span>Generate &amp; Publish Sample</span>
                            </>
                          )}
                        </button>

                        {session.hasStage1Prototype && !generatingStage1 && (
                          <div className="adm-person-actions" style={{ marginTop: 10, justifyContent: 'flex-start' }}>
                            <Link
                              id="admin-open-stage1-link"
                              to={`/stage1/${session.slug}`}
                              className="adm-btn adm-btn--primary adm-btn--sm"
                            >
                              <ExternalLink size={14} />
                              <span>Open Sample</span>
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

                        {stage1StatusMsg && (
                          <p className="adm-status-inline is-ok" style={{ marginTop: 8, display: 'block' }}>
                            {stage1StatusMsg}
                          </p>
                        )}
                      </div>
                    )}
                  </section>
                </>
              )}

              {/* JOURNEY TAB */}
              {inspectorTab === 'journey' && (
                <>
                  {/* 1-SENTENCE PLAIN-ENGLISH STORY SUMMARY */}
                  <section className="adm-card adm-card--forest">
                    <p className="adm-story-headline">{buildJourneyHeadline(session, summary)}</p>
                    {summary && summary.durationSeconds > 0 && (
                      <div className="adm-story-meta">
                        <span>
                          <Clock size={12} /> Spent {formatDwellSeconds(summary.durationSeconds)}
                        </span>
                        {summary.maxAudioProgress > 0 && (
                          <span>Voice note: {summary.maxAudioProgress}%</span>
                        )}
                      </div>
                    )}
                  </section>

                  {/* VISUAL MILESTONE CHECKLIST */}
                  <section className="adm-card">
                    <div className="adm-card-head" style={{ marginBottom: 10 }}>
                      <h3 className="adm-card-title">How Far They Got</h3>
                    </div>
                    <div className="adm-milestones">
                      {milestones.map((m) => (
                        <div key={m.key} className={`adm-milestone is-${m.status}`}>
                          <span className="adm-milestone-dot" aria-hidden="true">
                            {m.status === 'done' ? <Check size={11} strokeWidth={3} /> : null}
                          </span>
                          <span>{m.label}</span>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* PLAIN-ENGLISH STEP TIMELINE */}
                  <section className="adm-card">
                    <div className="adm-card-head" style={{ marginBottom: 12 }}>
                      <h3 className="adm-card-title">What They Did</h3>
                    </div>

                    {story.length === 0 ? (
                      <p className="adm-muted-copy">No recorded actions yet.</p>
                    ) : (
                      <div className="adm-story-list">
                        {story.map((ev) => (
                          <div key={ev.id} className="adm-story-item">
                            <span className={`adm-story-dot is-${ev.tone}`} aria-hidden="true" />
                            <div className="adm-story-body">
                              <div className="adm-story-title">{ev.title}</div>
                              {ev.detail && <div className="adm-story-detail">{ev.detail}</div>}
                              <div className="adm-story-time">
                                <span>{ev.timeLabel}</span>
                                {ev.gapLabel && <span className="adm-story-gap">{ev.gapLabel}</span>}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* OPTIONAL RAW DEBUG TOGGLE */}
                    {rawEvents.length > 0 && (
                      <div className="adm-raw-wrap">
                        <button
                          type="button"
                          className="adm-raw-toggle"
                          onClick={() => setShowRawEvents((v) => !v)}
                        >
                          <span>{showRawEvents ? 'Hide' : 'Show'} raw activity ({rawEvents.length})</span>
                          {showRawEvents ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>

                        {showRawEvents && (
                          <div className="adm-raw-list">
                            {rawEvents.map((ev) => (
                              <div key={`${ev.id}-${ev.eventId}`} className="adm-raw-row">
                                <div>
                                  <strong>{humanizeAction(ev.actionName)}</strong>
                                  {ev.step && (
                                    <span className="adm-person-meta"> · {humanizeStep(ev.step)}</span>
                                  )}
                                </div>
                                <span className="adm-mono adm-person-meta">
                                  {formatShortTime(ev.clientTs, ev.createdAt)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                </>
              )}
            </>
          ) : null}
        </div>

        {/* STICKY FOOTER (MOBILE) */}
        <footer className="adm-sheet-footer">
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="adm-btn adm-btn--emerald"
              style={{ flex: '1 1 auto' }}
            >
              <MessageSquare size={16} />
              <span>Message on WhatsApp</span>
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
