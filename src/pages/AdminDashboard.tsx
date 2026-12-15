import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ExternalLink,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Settings,
  Upload,
} from 'lucide-react';
import type { ProjectSessionDTO, ScopingMessageDTO } from '../types';
import { formatMoney } from '../lib/stage4Pricing';
import {
  approveAdminPayment,
  fetchAdminOverview,
  fetchAdminSessionDetail,
  generateAdminStage1,
  updateAdminConfig,
  updateAdminStage1Publish,
  uploadAdminAudio,
} from '../lib/api';

type AdminTab = 'all' | 'paid' | 'leads' | 'inquiries' | 'settings';

function formatSessionFee(s: ProjectSessionDTO): string {
  const currency = (s.paymentCurrency || 'NGN').toUpperCase();
  const amount = s.paymentAmount > 0 ? s.paymentAmount : s.amountNgn;
  if (!amount) return 'Pending';
  if (currency !== 'NGN' && s.amountNgn > 0) {
    return `${formatMoney(amount, currency)} (${formatMoney(s.amountNgn, 'NGN')})`;
  }
  return formatMoney(amount, currency);
}

function buildWhatsAppHref(contact: string, visitorCountry: string | undefined, message: string): string {
  const trimmed = contact.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits || trimmed.includes('@')) return '';
  const waNumber = trimmed.startsWith('+')
    ? digits
    : digits.startsWith('0')
      ? `234${digits.slice(1)}`
      : digits.startsWith('234')
        ? digits
        : !visitorCountry || visitorCountry.toUpperCase() === 'NG'
          ? `234${digits}`
          : digits;
  return `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
}

export function AdminDashboard() {
  const [passcode, setPasscode] = useState(
    () => (typeof window !== 'undefined' ? window.sessionStorage.getItem('aliax_admin_passcode') || '' : '')
  );
  const [passInput, setPassInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [loading, setLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('all');
  const [metrics, setMetrics] = useState<{
    totalSessions: number;
    previewsGenerated: number;
    contactsCaptured: number;
    proofsUploaded: number;
    paidCount: number;
    exitInquiriesCount: number;
    revenueNgn: number;
  } | null>(null);
  const [sessions, setSessions] = useState<ProjectSessionDTO[]>([]);
  const [inquiries, setInquiries] = useState<
    Array<{
      id: string;
      session_id: string | null;
      from_step: string;
      whatsapp_contact: string;
      question: string;
      price_seen: number;
      anchor_price_seen: number;
      status: string;
      created_at: string;
    }>
  >([]);
  const [configState, setConfigState] = useState<Record<string, string | number>>({});
  const [keyStatus, setKeyStatus] = useState({ openRouter: false, korapaySecret: false });

  // Selected Session Inspector
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    session: ProjectSessionDTO & { stage1PrototypeHtml?: string };
    messages: ScopingMessageDTO[];
  } | null>(null);
  const [engineerNotes, setEngineerNotes] = useState('');
  const [generatingStage1, setGeneratingStage1] = useState(false);
  const [stage1StatusMsg, setStage1StatusMsg] = useState('');

  // Settings form states
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);

  const loadOverview = useCallback(async (code: string) => {
    setLoading(true);
    setAuthError('');
    try {
      const data = await fetchAdminOverview(code);
      setMetrics(data.metrics);
      setSessions(data.sessions);
      setInquiries(data.inquiries);
      setConfigState(data.config);
      setKeyStatus({
        openRouter: data.hasOpenRouterKey,
        korapaySecret: data.hasKorapaySecretKey,
      });
      window.sessionStorage.setItem('aliax_admin_passcode', code);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
      setPasscode('');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!passcode) return;
    let active = true;
    fetchAdminOverview(passcode)
      .then((data) => {
        if (!active) return;
        setMetrics(data.metrics);
        setSessions(data.sessions);
        setInquiries(data.inquiries);
        setConfigState(data.config);
        setKeyStatus({
          openRouter: data.hasOpenRouterKey,
          korapaySecret: data.hasKorapaySecretKey,
        });
        window.sessionStorage.setItem('aliax_admin_passcode', passcode);
      })
      .catch((err) => {
        if (!active) return;
        setAuthError(err instanceof Error ? err.message : 'Login failed');
        setPasscode('');
      });
    return () => {
      active = false;
    };
  }, [passcode]);

  const openDetail = async (sessionId: string) => {
    setSelectedId(sessionId);
    setStage1StatusMsg('');
    try {
      const res = await fetchAdminSessionDetail(passcode, sessionId);
      setDetail({ session: res.session, messages: res.messages });
      setEngineerNotes(res.session.stage1EngineerNotes || '');
    } catch (err) {
      setStage1StatusMsg(err instanceof Error ? err.message : 'Failed to load dossier');
    }
  };

  const handleGenerateStage1 = async () => {
    if (!detail || !passcode) return;
    setGeneratingStage1(true);
    setStage1StatusMsg('');
    try {
      const res = await generateAdminStage1(passcode, detail.session.id, engineerNotes);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              session: {
                ...prev.session,
                ...res.session,
                stage1PrototypeHtml: res.stage1PrototypeHtml,
              },
            }
          : null
      );
      setStage1StatusMsg(
        `Stage-1 Working Prototype generated (${res.usedFallback ? 'Fallback' : 'Live AI'}) & published at /stage1/${res.session.slug}!`
      );
      await loadOverview(passcode);
    } catch (err) {
      setStage1StatusMsg(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setGeneratingStage1(false);
    }
  };

  const handleApprovePayment = async (sessionId: string) => {
    if (!passcode) return;
    await approveAdminPayment(passcode, sessionId);
    await loadOverview(passcode);
    if (detail?.session.id === sessionId) {
      await openDetail(sessionId);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode) return;
    setSavingSettings(true);
    setSettingsMsg('');
    try {
      await updateAdminConfig(passcode, {
        commitment_fee: Number(configState.commitment_fee) || 5000,
        standard_anchor_fee: Number(configState.standard_anchor_fee) || 25000,
        audio_enabled: Boolean(Number(configState.audio_enabled)),
        text_gate_enabled: Boolean(Number(configState.text_gate_enabled)),
        admin_whatsapp: String(configState.admin_whatsapp || '2347081912104'),
        lead_engineer_name: String(configState.lead_engineer_name || 'Victor Ogazie'),
        scoping_model: String(configState.scoping_model || 'google/gemini-2.5-flash-lite'),
        preview_model: String(configState.preview_model || 'google/gemini-2.5-flash-lite'),
        ai_mode: configState.ai_mode === 'instant_only' ? 'instant_only' : 'hybrid',
        reasoning_effort: String(configState.reasoning_effort || 'medium'),
        korapay_public_key: String(configState.korapay_public_key || ''),
        fallback_bank_name: String(configState.fallback_bank_name || ''),
        fallback_account_number: String(configState.fallback_account_number || ''),
        fallback_account_name: String(configState.fallback_account_name || ''),
        telegram_bot_token: String(configState.telegram_bot_token || ''),
        telegram_chat_id: String(configState.telegram_chat_id || ''),
      });
      setSettingsMsg('Platform settings saved to Cloudflare D1.');
      await loadOverview(passcode);
    } catch (err) {
      setSettingsMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleUploadCustomAudio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!audioFile || !passcode) return;
    setUploadingAudio(true);
    setSettingsMsg('');
    try {
      const res = await uploadAdminAudio(passcode, audioFile);
      setConfigState((prev) => ({ ...prev, audio_url: res.audioUrl }));
      setSettingsMsg(`Custom woman voice uploaded to R2 (${res.audioUrl}).`);
      setAudioFile(null);
    } catch (err) {
      setSettingsMsg(err instanceof Error ? err.message : 'Audio upload failed');
    } finally {
      setUploadingAudio(false);
    }
  };

  if (!passcode) {
    return (
      <div className="page-shell">
        <div className="main-container" style={{ maxWidth: 440, paddingTop: 60 }}>
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <Lock size={20} color="var(--navy-primary)" />
              <h1 style={{ margin: 0, fontSize: 20 }}>Aliax Engineering Command Center</h1>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 0 }}>
              Enter your admin passcode to inspect leads, receipts, Stage-1 prototypes, and settings.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (passInput.trim()) {
                  setPasscode(passInput.trim());
                }
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <input
                id="admin-passcode-input"
                type="password"
                className="admin-input"
                placeholder="Enter admin passcode"
                value={passInput}
                onChange={(e) => setPassInput(e.target.value)}
              />
              {authError && (
                <p style={{ margin: 0, color: 'var(--red-danger)', fontSize: 13 }}>{authError}</p>
              )}
              <button id="admin-login-btn" type="submit" className="btn btn-primary btn-full">
                Unlock Admin Dashboard
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const filteredSessions = sessions.filter((s) => {
    if (tab === 'paid') return s.paymentStatus === 'paid' || s.paymentStatus === 'proof_uploaded';
    if (tab === 'leads') return s.contactCaptured && s.paymentStatus === 'unpaid';
    return true;
  });

  return (
    <div className="page-shell">
      <header className="site-header">
        <div className="site-header-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="brand-mark">AX</div>
            <div>
              <div className="brand-name">Aliax Command Center</div>
              <div className="brand-sub">
                OpenRouter: {keyStatus.openRouter ? 'Connected' : 'Fallback'} · Korapay:{' '}
                {keyStatus.korapaySecret ? 'Live' : 'Demo/Receipt'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              id="admin-refresh-btn"
              type="button"
              className="btn btn-outline"
              style={{ minHeight: 38, padding: '6px 12px', fontSize: 12 }}
              onClick={() => void loadOverview(passcode)}
            >
              <RefreshCw size={14} />
              <span>Refresh</span>
            </button>
            <Link to="/" className="btn btn-outline" style={{ minHeight: 38, padding: '6px 12px', fontSize: 12 }}>
              Open Live Funnel
            </Link>
          </div>
        </div>
      </header>

      <div className="main-container main-container-wide">
        {metrics && (
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">Total Sessions</div>
              <div className="kpi-value">{metrics.totalSessions}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Previews Built</div>
              <div className="kpi-value">{metrics.previewsGenerated}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Contacts Saved (Step 3)</div>
              <div className="kpi-value">{metrics.contactsCaptured}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Paid / Receipts</div>
              <div className="kpi-value">
                {metrics.paidCount} ({metrics.proofsUploaded} pending)
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Confirmed Revenue</div>
              <div className="kpi-value">₦{metrics.revenueNgn.toLocaleString()}</div>
            </div>
          </div>
        )}

        <div className="tabs-row">
          <button id="admin-tab-all" type="button" className={`tab-btn ${tab === 'all' ? 'active' : ''}`} onClick={() => setTab('all')}>
            All Sessions ({sessions.length})
          </button>
          <button id="admin-tab-paid" type="button" className={`tab-btn ${tab === 'paid' ? 'active' : ''}`} onClick={() => setTab('paid')}>
            Paid &amp; Receipts
          </button>
          <button id="admin-tab-leads" type="button" className={`tab-btn ${tab === 'leads' ? 'active' : ''}`} onClick={() => setTab('leads')}>
            Captured Unpaid Leads
          </button>
          <button id="admin-tab-inquiries" type="button" className={`tab-btn ${tab === 'inquiries' ? 'active' : ''}`} onClick={() => setTab('inquiries')}>
            Exit Questions ({inquiries.length})
          </button>
          <button id="admin-tab-settings" type="button" className={`tab-btn ${tab === 'settings' ? 'active' : ''}`} onClick={() => setTab('settings')}>
            <Settings size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} />
            Settings &amp; Audio
          </button>
        </div>

        {loading && !metrics && <div className="card">Loading Cloudflare D1 data…</div>}

        {/* SESSIONS LIST + DOSSIER INSPECTOR */}
        {(tab === 'all' || tab === 'paid' || tab === 'leads') && (
          <div style={{ display: 'grid', gridTemplateColumns: selectedId ? '1fr 1.15fr' : '1fr', gap: 16, alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {filteredSessions.length === 0 ? (
                <div className="card" style={{ color: 'var(--text-secondary)' }}>No sessions match this filter yet.</div>
              ) : (
                filteredSessions.map((s) => {
                  const waHref = buildWhatsAppHref(
                    s.notifContact,
                    s.visitorCountry,
                    `Hello ${s.ownerName || ''}, this is ${String(configState.lead_engineer_name || 'Victor')} from Aliax Services following up on ${s.projectTitle} (#${s.referenceCode}).`
                  );
                  const isUrgent = /as soon as possible/i.test(s.launchTimeline || '');
                  return (
                    <div
                      key={s.id}
                      className="card"
                      style={{
                        padding: 15,
                        borderColor: selectedId === s.id ? 'var(--navy-primary)' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 15 }}>
                          {s.projectTitle || s.projectType} <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>#{s.referenceCode}</span>
                        </strong>
                        <span
                          className={`status-pill ${
                            s.paymentStatus === 'paid'
                              ? 'paid'
                              : s.paymentStatus === 'proof_uploaded'
                              ? 'proof'
                              : 'lead'
                          }`}
                        >
                          {s.paymentStatus === 'paid'
                            ? 'Paid'
                            : s.paymentStatus === 'proof_uploaded'
                            ? 'Receipt Uploaded'
                            : s.contactCaptured
                            ? 'Contact Saved'
                            : s.funnelStep}
                        </span>
                      </div>

                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                        Geo: <strong>{s.visitorCountry || 'NG'}</strong> · Owner: <strong>{s.ownerName || 'Not entered yet'}</strong> · Contact:{' '}
                        <span className="mono">{s.notifDisplay || s.notifContact || 'Pending'}</span> · Fee:{' '}
                        <strong className="mono">{formatSessionFee(s)}</strong>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '3px 9px',
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 700,
                            background: s.budgetRange ? '#ecfdf5' : 'var(--bg-subtle)',
                            color: s.budgetRange ? '#047857' : 'var(--text-muted)',
                            border: s.budgetRange ? '1px solid rgba(5, 150, 105, 0.28)' : '1px solid var(--border-subtle)',
                          }}
                        >
                          Budget: {s.budgetRange || 'Pending'}
                        </span>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '3px 9px',
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 700,
                            background: isUrgent ? '#fef3c7' : s.launchTimeline ? '#eff6ff' : 'var(--bg-subtle)',
                            color: isUrgent ? '#92400e' : s.launchTimeline ? '#1e40af' : 'var(--text-muted)',
                            border: isUrgent
                              ? '1px solid rgba(217, 119, 6, 0.35)'
                              : s.launchTimeline
                                ? '1px solid rgba(59, 130, 246, 0.25)'
                                : '1px solid var(--border-subtle)',
                          }}
                        >
                          Timeline: {s.launchTimeline || 'Pending'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                        <button
                          id={`inspect-session-${s.referenceCode}`}
                          type="button"
                          className="btn btn-primary"
                          style={{ minHeight: 36, padding: '6px 12px', fontSize: 12 }}
                          onClick={() => void openDetail(s.id)}
                        >
                          Open Dossier &amp; Stage-1 Builder
                        </button>
                        {waHref && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-emerald"
                            style={{ minHeight: 36, padding: '6px 12px', fontSize: 12 }}
                          >
                            <MessageSquare size={14} />
                            <span>WhatsApp Lead</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {selectedId && detail && (
              <div className="card" style={{ position: 'sticky', top: 76 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 18 }}>
                      {detail.session.projectTitle} (#{detail.session.referenceCode})
                    </h2>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      Geo: {detail.session.visitorCountry || 'NG'} · Owner: {detail.session.ownerName || 'Pending'} · {detail.session.notifDisplay || detail.session.notifContact || 'No contact'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                    onClick={() => setSelectedId(null)}
                  >
                    Close
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                    gap: 8,
                    marginBottom: 14,
                    padding: 12,
                    borderRadius: 12,
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 12,
                  }}
                >
                  <div>
                    <span style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      Budget Range
                    </span>
                    <strong style={{ color: detail.session.budgetRange ? '#047857' : 'var(--text-secondary)' }}>
                      {detail.session.budgetRange || 'Not selected'}
                    </strong>
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      Launch Timeline
                    </span>
                    <strong
                      style={{
                        color: /as soon as possible/i.test(detail.session.launchTimeline || '')
                          ? '#92400e'
                          : 'var(--text-primary)',
                      }}
                    >
                      {detail.session.launchTimeline || 'Not selected'}
                    </strong>
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      Geo / Market
                    </span>
                    <strong>{detail.session.visitorCountry || 'NG'}</strong>
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      Payment ({detail.session.paymentStatus})
                    </span>
                    <strong className="mono">{formatSessionFee(detail.session)}</strong>
                  </div>
                </div>

                {detail.session.proofUrl && (
                  <div style={{ marginBottom: 14, padding: 12, borderRadius: 12, background: 'var(--amber-soft)', border: '1px solid var(--amber-border)' }}>
                    <strong style={{ fontSize: 13, display: 'block', marginBottom: 6 }}>
                      Uploaded Transfer Proof:
                    </strong>
                    <a
                      href={`${detail.session.proofUrl}?passcode=${encodeURIComponent(passcode)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ fontSize: 12, fontWeight: 700, display: 'inline-block', marginBottom: 8 }}
                    >
                      Open Receipt File ↗
                    </a>
                    {detail.session.paymentStatus !== 'paid' && (
                      <div>
                        <button
                          id="admin-approve-payment-btn"
                          type="button"
                          className="btn btn-emerald"
                          style={{ minHeight: 38, padding: '7px 14px', fontSize: 13 }}
                          onClick={() => void handleApprovePayment(detail.session.id)}
                        >
                          <CheckCircle2 size={15} />
                          <span>Approve {formatSessionFee(detail.session)} Payment</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* 1-Click Stage-1 Working Prototype Builder */}
                <div style={{ padding: 14, borderRadius: 14, background: 'var(--bg-subtle)', marginBottom: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                    <Layers size={16} color="#059669" />
                    <strong style={{ fontSize: 14 }}>1-Click Stage-1 Working Prototype Builder</strong>
                  </div>
                  <textarea
                    id="stage1-notes-input"
                    rows={2}
                    className="admin-input"
                    placeholder="Optional engineer instructions (e.g. include 5 interactive UTME math questions + live grading + Admin table)"
                    value={engineerNotes}
                    onChange={(e) => setEngineerNotes(e.target.value)}
                    style={{ marginBottom: 10 }}
                  />
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <button
                      id="generate-stage1-btn"
                      type="button"
                      className="btn btn-emerald"
                      style={{ minHeight: 40, padding: '8px 14px', fontSize: 13 }}
                      disabled={generatingStage1}
                      onClick={() => void handleGenerateStage1()}
                    >
                      {generatingStage1 ? (
                        <>
                          <Loader2 size={15} />
                          <span>Generating Multi-Screen Build…</span>
                        </>
                      ) : (
                        <>
                          <Layers size={15} />
                          <span>Generate &amp; Publish Stage-1 Working Prototype</span>
                        </>
                      )}
                    </button>

                    {detail.session.hasStage1Prototype && !generatingStage1 && (
                      <>
                        <Link
                          id="admin-open-stage1-link"
                          to={`/stage1/${detail.session.slug}`}
                          className="btn btn-primary"
                          style={{ minHeight: 40, padding: '8px 14px', fontSize: 13 }}
                        >
                          <ExternalLink size={14} />
                          <span>View Live /stage1/{detail.session.slug}</span>
                        </Link>
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ minHeight: 40, padding: '8px 12px', fontSize: 12 }}
                          onClick={async () => {
                            await updateAdminStage1Publish(
                              passcode,
                              detail.session.id,
                              !detail.session.stage1Published
                            );
                            await openDetail(detail.session.id);
                          }}
                        >
                          {detail.session.stage1Published ? 'Unpublish' : 'Publish'}
                        </button>
                      </>
                    )}
                  </div>
                  {stage1StatusMsg && (
                    <p style={{ margin: '8px 0 0', fontSize: 12, fontWeight: 700, color: '#047857' }}>
                      {stage1StatusMsg}
                    </p>
                  )}
                </div>

                <strong style={{ fontSize: 13, display: 'block', marginBottom: 8 }}>
                  AI Scoping Transcript ({detail.messages.length} messages)
                </strong>
                <div
                  style={{
                    maxHeight: 220,
                    overflowY: 'auto',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 12,
                    padding: 12,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    fontSize: 12,
                  }}
                >
                  {detail.messages.map((m) => (
                    <div key={m.id}>
                      <strong style={{ color: m.role === 'user' ? 'var(--navy-primary)' : '#047857' }}>
                        {m.role === 'user' ? 'CLIENT' : 'ARCHITECT'}:
                      </strong>{' '}
                      <span>{m.content}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* EXIT INQUIRIES */}
        {tab === 'inquiries' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {inquiries.length === 0 ? (
              <div className="card">No exit-intent questions submitted yet.</div>
            ) : (
              inquiries.map((inq) => (
                <div key={inq.id} className="card" style={{ padding: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <strong className="mono">{inq.whatsapp_contact}</strong>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      From {inq.from_step} · Saw ₦{inq.price_seen.toLocaleString()} (Anchor ₦{inq.anchor_price_seen.toLocaleString()})
                    </span>
                  </div>
                  <p style={{ margin: '8px 0 10px', fontSize: 14 }}>{inq.question}</p>
                  <a
                    href={`https://wa.me/${inq.whatsapp_contact.replace(/\D/g, '').replace(/^0/, '234')}?text=${encodeURIComponent(`Hello, this is Victor from Aliax Services replying to your question: "${inq.question}"`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-emerald"
                    style={{ minHeight: 36, padding: '6px 12px', fontSize: 12 }}
                  >
                    <MessageSquare size={14} />
                    <span>Reply on WhatsApp</span>
                  </a>
                </div>
              ))
            )}
          </div>
        )}

        {/* PLATFORM SETTINGS & AUDIO UPLOAD */}
        {tab === 'settings' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <form className="card" onSubmit={handleSaveConfig}>
              <h2 style={{ marginTop: 0, fontSize: 18 }}>Pricing, AI Model, Korapay &amp; Contact Settings</h2>
              <div className="admin-form-grid">
                <div>
                  <label className="field-label" style={{ display: 'block', marginBottom: 4 }}>Commitment Fee (₦)</label>
                  <input
                    className="admin-input mono"
                    type="number"
                    value={configState.commitment_fee ?? 5000}
                    onChange={(e) => setConfigState((p) => ({ ...p, commitment_fee: Number(e.target.value) }))}
                  />
                </div>
                <div>
                  <label className="field-label" style={{ display: 'block', marginBottom: 4 }}>Crossed-Out Anchor Fee (₦)</label>
                  <input
                    className="admin-input mono"
                    type="number"
                    value={configState.standard_anchor_fee ?? 25000}
                    onChange={(e) => setConfigState((p) => ({ ...p, standard_anchor_fee: Number(e.target.value) }))}
                  />
                </div>
                <div>
                  <label className="field-label" style={{ display: 'block', marginBottom: 4 }}>Admin WhatsApp (234...)</label>
                  <input
                    className="admin-input mono"
                    value={configState.admin_whatsapp ?? '2347081912104'}
                    onChange={(e) => setConfigState((p) => ({ ...p, admin_whatsapp: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="field-label" style={{ display: 'block', marginBottom: 4 }}>Lead Engineer Name</label>
                  <input
                    className="admin-input"
                    value={configState.lead_engineer_name ?? 'Victor Ogazie'}
                    onChange={(e) => setConfigState((p) => ({ ...p, lead_engineer_name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="field-label" style={{ display: 'block', marginBottom: 4 }}>Scoping AI Model (OpenRouter)</label>
                  <input
                    className="admin-input mono"
                    value={configState.scoping_model ?? 'google/gemini-2.5-flash-lite'}
                    placeholder="google/gemini-2.5-flash-lite"
                    onChange={(e) => setConfigState((p) => ({ ...p, scoping_model: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="field-label" style={{ display: 'block', marginBottom: 4 }}>Preview / Blueprint Model</label>
                  <input
                    className="admin-input mono"
                    value={configState.preview_model ?? 'google/gemini-2.5-flash-lite'}
                    placeholder="google/gemini-2.5-flash-lite"
                    onChange={(e) => setConfigState((p) => ({ ...p, preview_model: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="field-label" style={{ display: 'block', marginBottom: 4 }}>Scoping &amp; Blueprint Engine Mode</label>
                  <select
                    className="admin-input"
                    value={configState.ai_mode ?? 'hybrid'}
                    onChange={(e) =>
                      setConfigState((p) => ({
                        ...p,
                        ai_mode: e.target.value === 'instant_only' ? 'instant_only' : 'hybrid',
                      }))
                    }
                  >
                    <option value="hybrid">Hybrid (OpenRouter AI + Instant Failover)</option>
                    <option value="instant_only">Instant Engine Only (₦0 AI Cost)</option>
                  </select>
                </div>
                <div>
                  <label className="field-label" style={{ display: 'block', marginBottom: 4 }}>Korapay Public Key (pk_...)</label>
                  <input
                    className="admin-input mono"
                    value={configState.korapay_public_key ?? ''}
                    placeholder="pk_live_... or pk_test_..."
                    onChange={(e) => setConfigState((p) => ({ ...p, korapay_public_key: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="field-label" style={{ display: 'block', marginBottom: 4 }}>Fallback Settlement Account</label>
                  <input
                    className="admin-input mono"
                    value={configState.fallback_account_number ?? ''}
                    onChange={(e) => setConfigState((p) => ({ ...p, fallback_account_number: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="field-label" style={{ display: 'block', marginBottom: 4 }}>Telegram Bot Token (Optional)</label>
                  <input
                    className="admin-input mono"
                    value={configState.telegram_bot_token ?? ''}
                    onChange={(e) => setConfigState((p) => ({ ...p, telegram_bot_token: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="field-label" style={{ display: 'block', marginBottom: 4 }}>Telegram Chat ID (Optional)</label>
                  <input
                    className="admin-input mono"
                    value={configState.telegram_chat_id ?? ''}
                    onChange={(e) => setConfigState((p) => ({ ...p, telegram_chat_id: e.target.value }))}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: 20, marginTop: 14, flexWrap: 'wrap', fontSize: 13, fontWeight: 700 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(Number(configState.audio_enabled ?? 1))}
                    onChange={(e) => setConfigState((p) => ({ ...p, audio_enabled: e.target.checked ? 1 : 0 }))}
                  />
                  Woman&apos;s Voice Gate Enabled (98% Listen Required)
                </label>
              </div>

              <div style={{ marginTop: 16 }}>
                <button id="admin-save-config-btn" type="submit" className="btn btn-primary" disabled={savingSettings}>
                  {savingSettings ? 'Saving…' : 'Save Platform Settings'}
                </button>
              </div>
              {settingsMsg && (
                <p style={{ marginTop: 10, fontSize: 13, fontWeight: 700, color: '#047857' }}>{settingsMsg}</p>
              )}
            </form>

            <form className="card" onSubmit={handleUploadCustomAudio}>
              <h3 style={{ marginTop: 0, fontSize: 16 }}>Upload Custom Nigerian Woman&apos;s Voice MP3 (R2 Storage)</h3>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Current audio URL: <code className="mono">{String(configState.audio_url || '/audio/final-cta.mp3')}</code>
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                <input
                  id="admin-audio-upload-input"
                  type="file"
                  accept="audio/mpeg,audio/mp3,audio/wav,audio/mp4"
                  onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                />
                <button
                  id="admin-audio-upload-btn"
                  type="submit"
                  className="btn btn-emerald"
                  disabled={!audioFile || uploadingAudio}
                >
                  <Upload size={15} />
                  <span>{uploadingAudio ? 'Uploading to R2…' : 'Upload & Activate Custom Audio'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
