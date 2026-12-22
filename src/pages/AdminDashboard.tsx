import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ExternalLink,
  Inbox,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Settings,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { AdminFlag, FunnelDropoffStep, ProjectSessionDTO } from '../types';
import {
  approveAdminPayment,
  clearAllAdminData,
  clearSavedAdminPasscode,
  deleteAdminSession,
  fetchAdminOverview,
  fetchAdminSessionDetail,
  generateAdminStage1,
  isAdminAuthError,
  readSavedAdminPasscode,
  saveAdminPasscode,
  updateAdminConfig,
  updateAdminSessionManage,
  updateAdminStage1Publish,
  uploadAdminAudio,
} from '../lib/api';
import {
  formatFlagLabel,
  getFurthestStepRank,
  type AdminInquiry,
  type AdminKeyStatus,
  type AdminMetrics,
  type AdminSessionDetailState,
  type AdminTab,
  type InspectorTab,
  type SortMode,
  type TimelineFilter,
  type UserFilter,
} from '../components/admin/adminUtils';
import { AdminOverviewView } from '../components/admin/AdminOverviewView';
import { AdminUsersView } from '../components/admin/AdminUsersView';
import { AdminInquiriesView } from '../components/admin/AdminInquiriesView';
import { AdminSettingsView } from '../components/admin/AdminSettingsView';
import { AdminSessionSheet } from '../components/admin/AdminSessionSheet';
import '../styles/admin.css';

const PAGE_TITLES: Record<AdminTab, { title: string; sub: string }> = {
  overview: { title: 'Overview', sub: 'Live funnel health, proofs & hot leads' },
  users: { title: 'Users', sub: 'Search, filter & inspect every session' },
  inquiries: { title: 'Inbox', sub: 'Exit-intent questions from visitors' },
  settings: { title: 'Settings', sub: 'Pricing, AI routing, audio & data controls' },
};

export function AdminDashboard() {
  const [passcode, setPasscode] = useState('');
  const [authChecking, setAuthChecking] = useState(() => Boolean(readSavedAdminPasscode()));
  const [loggingIn, setLoggingIn] = useState(false);
  const [passInput, setPassInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [loading, setLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('recent');

  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [funnelDropoff, setFunnelDropoff] = useState<FunnelDropoffStep[]>([]);
  const [sessions, setSessions] = useState<ProjectSessionDTO[]>([]);
  const [inquiries, setInquiries] = useState<AdminInquiry[]>([]);
  const [configState, setConfigState] = useState<Record<string, string | number>>({});
  const [keyStatus, setKeyStatus] = useState<AdminKeyStatus>({ openRouter: false, korapaySecret: false });

  // Selected session sheet
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminSessionDetailState | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const detailRequestIdRef = useRef(0);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('dossier');
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');

  // Admin flag & notes state
  const [adminNotesDraft, setAdminNotesDraft] = useState('');
  const [savingManage, setSavingManage] = useState(false);
  const [manageStatusMsg, setManageStatusMsg] = useState('');
  const [manageStatusIsError, setManageStatusIsError] = useState(false);

  // Admin delete / wipe state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [wipeConfirmText, setWipeConfirmText] = useState('');
  const [wipingAllData, setWipingAllData] = useState(false);
  const [adminNoticeMsg, setAdminNoticeMsg] = useState('');
  const [adminNoticeIsError, setAdminNoticeIsError] = useState(false);

  // Stage-1 builder state
  const [engineerNotes, setEngineerNotes] = useState('');
  const [generatingStage1, setGeneratingStage1] = useState(false);
  const [stage1StatusMsg, setStage1StatusMsg] = useState('');

  // Settings form state
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);

  const resetAdminSession = useCallback((errorMsg = '') => {
    clearSavedAdminPasscode();
    setPasscode('');
    setPassInput('');
    setAuthError(errorMsg);
    setMetrics(null);
    setFunnelDropoff([]);
    setSessions([]);
    setInquiries([]);
    setSelectedId(null);
    setDetail(null);
    setConfirmDeleteId(null);
    setAdminNoticeMsg('');
    setAdminNoticeIsError(false);
    setActiveTab('overview');
  }, []);

  const handleAdminAuthError = useCallback(
    (err: unknown): boolean => {
      if (!isAdminAuthError(err)) return false;
      resetAdminSession(err instanceof Error ? err.message : 'Invalid admin passcode');
      return true;
    },
    [resetAdminSession]
  );

  const applyOverviewData = useCallback(
    (data: Awaited<ReturnType<typeof fetchAdminOverview>>, code: string) => {
      setMetrics(data.metrics);
      setFunnelDropoff(data.funnelDropoff || []);
      setSessions(data.sessions);
      setInquiries(data.inquiries);
      setConfigState(data.config);
      setKeyStatus({
        openRouter: data.hasOpenRouterKey,
        korapaySecret: data.hasKorapaySecretKey,
      });
      saveAdminPasscode(code);
    },
    []
  );

  const loadOverview = useCallback(
    async (code: string) => {
      setLoading(true);
      setAuthError('');
      try {
        const data = await fetchAdminOverview(code);
        applyOverviewData(data, code);
      } catch (err) {
        if (handleAdminAuthError(err)) return;
        setAdminNoticeIsError(true);
        setAdminNoticeMsg(err instanceof Error ? err.message : 'Failed to refresh dashboard');
      } finally {
        setLoading(false);
      }
    },
    [applyOverviewData, handleAdminAuthError]
  );

  useEffect(() => {
    const savedPasscode = readSavedAdminPasscode();
    if (!savedPasscode) return;
    let active = true;
    fetchAdminOverview(savedPasscode)
      .then((data) => {
        if (!active) return;
        applyOverviewData(data, savedPasscode);
        setPasscode(savedPasscode);
      })
      .catch((err) => {
        if (!active) return;
        if (isAdminAuthError(err)) {
          clearSavedAdminPasscode();
        }
        setPasscode('');
        setAuthError('');
      })
      .finally(() => {
        if (active) {
          setAuthChecking(false);
        }
      });
    return () => {
      active = false;
    };
  }, [applyOverviewData]);

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const candidate = passInput.trim();
    if (!candidate || loggingIn) return;
    setLoggingIn(true);
    setAuthError('');
    try {
      const data = await fetchAdminOverview(candidate);
      applyOverviewData(data, candidate);
      setPasscode(candidate);
      setPassInput('');
    } catch (err) {
      clearSavedAdminPasscode();
      setPasscode('');
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = () => {
    resetAdminSession('');
  };

  const openDetail = useCallback(
    async (sessionId: string, preferredTab?: InspectorTab) => {
      if (!passcode) return;
      const reqId = ++detailRequestIdRef.current;
      const existing = sessions.find((s) => s.id === sessionId);
      const defaultTab: InspectorTab =
        preferredTab ||
        (existing &&
        (existing.paymentStatus === 'proof_uploaded' ||
          existing.paymentStatus === 'paid' ||
          existing.contactCaptured)
          ? 'dossier'
          : 'timeline');

      setSelectedId(sessionId);
      setConfirmDeleteId(null);
      setDetailLoading(true);
      setDetailError('');
      setStage1StatusMsg('');
      setManageStatusMsg('');
      setManageStatusIsError(false);
      setInspectorTab(defaultTab);
      setTimelineFilter('all');

      try {
        const res = await fetchAdminSessionDetail(passcode, sessionId);
        if (reqId !== detailRequestIdRef.current) return;
        setDetail({
          session: res.session,
          messages: res.messages,
          transactions: res.transactions || [],
          events: res.events || [],
          forensicSummary: res.forensicSummary,
        });
        setEngineerNotes(res.session.stage1EngineerNotes || '');
        setAdminNotesDraft(res.session.adminNotes || '');
      } catch (err) {
        if (reqId !== detailRequestIdRef.current) return;
        if (handleAdminAuthError(err)) return;
        setDetailError(err instanceof Error ? err.message : 'Failed to load dossier');
      } finally {
        if (reqId === detailRequestIdRef.current) {
          setDetailLoading(false);
        }
      }
    },
    [passcode, sessions, handleAdminAuthError]
  );

  const handleCloseSheet = useCallback(() => {
    detailRequestIdRef.current += 1;
    setSelectedId(null);
    setDetail(null);
    setDetailError('');
    setConfirmDeleteId(null);
  }, []);

  const handleSetAdminFlag = async (flag: AdminFlag) => {
    if (!detail || !passcode) return;
    setSavingManage(true);
    setManageStatusMsg('');
    setManageStatusIsError(false);
    try {
      const res = await updateAdminSessionManage(passcode, detail.session.id, { adminFlag: flag });
      setDetail((prev) => (prev ? { ...prev, session: { ...prev.session, ...res.session } } : null));
      setSessions((prev) => prev.map((s) => (s.id === res.session.id ? { ...s, ...res.session } : s)));
      setManageStatusMsg(flag ? `Flagged as ${formatFlagLabel(flag)}` : 'Flag cleared');
    } catch (err) {
      if (handleAdminAuthError(err)) return;
      setManageStatusIsError(true);
      setManageStatusMsg(err instanceof Error ? err.message : 'Failed to update flag');
    } finally {
      setSavingManage(false);
    }
  };

  const handleSaveAdminNotes = async () => {
    if (!detail || !passcode) return;
    setSavingManage(true);
    setManageStatusMsg('');
    setManageStatusIsError(false);
    try {
      const res = await updateAdminSessionManage(passcode, detail.session.id, {
        adminNotes: adminNotesDraft,
      });
      setDetail((prev) => (prev ? { ...prev, session: { ...prev.session, ...res.session } } : null));
      setSessions((prev) => prev.map((s) => (s.id === res.session.id ? { ...s, ...res.session } : s)));
      setManageStatusMsg('Admin notes saved.');
    } catch (err) {
      if (handleAdminAuthError(err)) return;
      setManageStatusIsError(true);
      setManageStatusMsg(err instanceof Error ? err.message : 'Failed to save notes');
    } finally {
      setSavingManage(false);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!passcode) return;
    setDeletingSessionId(sessionId);
    setAdminNoticeMsg('');
    setAdminNoticeIsError(false);
    try {
      const res = await deleteAdminSession(passcode, sessionId);
      setConfirmDeleteId(null);
      if (selectedId === sessionId) {
        setSelectedId(null);
        setDetail(null);
      }
      await loadOverview(passcode);
      setAdminNoticeMsg(
        `Deleted #${res.deletedReferenceCode} (${res.deletedCounts.messages} messages, ${res.deletedCounts.telemetry} events${res.deletedCounts.proofDeleted ? ', receipt proof' : ''}).`
      );
    } catch (err) {
      if (handleAdminAuthError(err)) return;
      setAdminNoticeIsError(true);
      setAdminNoticeMsg(err instanceof Error ? err.message : 'Failed to delete session');
    } finally {
      setDeletingSessionId(null);
    }
  };

  const handleQuickDeleteSession = (session: ProjectSessionDTO) => {
    void openDetail(session.id, 'dossier');
    setConfirmDeleteId(session.id);
  };

  const handleWipeAllUserData = async () => {
    if (!passcode || wipeConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setWipingAllData(true);
    setAdminNoticeMsg('');
    setAdminNoticeIsError(false);
    try {
      const res = await clearAllAdminData(passcode);
      setWipeConfirmText('');
      setConfirmDeleteId(null);
      setSelectedId(null);
      setDetail(null);
      await loadOverview(passcode);
      const c = res.deletedCounts;
      setAdminNoticeMsg(
        `Cleared all user data: ${c.sessions} sessions, ${c.messages} messages, ${c.telemetry} events, ${c.payments} payments, ${c.exits} inquiries, ${c.r2Proofs} receipt proofs. Settings & audio kept.`
      );
    } catch (err) {
      if (handleAdminAuthError(err)) return;
      setAdminNoticeIsError(true);
      setAdminNoticeMsg(err instanceof Error ? err.message : 'Failed to clear user data');
    } finally {
      setWipingAllData(false);
    }
  };

  const handleApprovePayment = async (sessionId: string) => {
    if (!passcode) return;
    try {
      await approveAdminPayment(passcode, sessionId);
      setAdminNoticeIsError(false);
      setAdminNoticeMsg('Payment approved and session marked as paid.');
      await loadOverview(passcode);
      if (detail?.session.id === sessionId) {
        await openDetail(sessionId, 'dossier');
      }
    } catch (err) {
      if (handleAdminAuthError(err)) return;
      setAdminNoticeIsError(true);
      setAdminNoticeMsg(err instanceof Error ? err.message : 'Failed to approve payment');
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
      if (handleAdminAuthError(err)) return;
      setStage1StatusMsg(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setGeneratingStage1(false);
    }
  };

  const handleToggleStage1Publish = async (published: boolean) => {
    if (!detail || !passcode) return;
    try {
      await updateAdminStage1Publish(passcode, detail.session.id, published);
      setDetail((prev) =>
        prev ? { ...prev, session: { ...prev.session, stage1Published: published } } : null
      );
      setStage1StatusMsg(
        published ? 'Stage-1 prototype published live.' : 'Stage-1 prototype unpublished.'
      );
      await loadOverview(passcode);
    } catch (err) {
      if (handleAdminAuthError(err)) return;
      setStage1StatusMsg(err instanceof Error ? err.message : 'Failed to update publish status');
    }
  };

  const handleConfigChange = useCallback((patch: Record<string, string | number>) => {
    setConfigState((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSaveConfig = async (e: FormEvent) => {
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
        scoping_model: String(configState.scoping_model || 'openai/gpt-oss-20b'),
        preview_model: String(configState.preview_model || 'openai/gpt-oss-20b'),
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
      if (handleAdminAuthError(err)) return;
      setSettingsMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleUploadCustomAudio = async (e: FormEvent) => {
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
      if (handleAdminAuthError(err)) return;
      setSettingsMsg(err instanceof Error ? err.message : 'Audio upload failed');
    } finally {
      setUploadingAudio(false);
    }
  };

  // Derived data for Overview & Users
  const filterCounts = useMemo<Record<UserFilter, number>>(() => {
    let paid = 0;
    let leads = 0;
    let flagged = 0;
    let droppedFinal = 0;
    for (const s of sessions) {
      if (s.paymentStatus === 'paid' || s.paymentStatus === 'proof_uploaded') paid += 1;
      if (s.contactCaptured && s.paymentStatus === 'unpaid') leads += 1;
      if (s.adminFlag) flagged += 1;
      if (
        s.paymentStatus === 'unpaid' &&
        (s.maxVisitedStep === 'final_commitment' || s.funnelStep === 'final_commitment')
      ) {
        droppedFinal += 1;
      }
    }
    return {
      all: sessions.length,
      paid,
      leads,
      flagged,
      dropped_final: droppedFinal,
    };
  }, [sessions]);

  const pendingProofs = useMemo(
    () => sessions.filter((s) => s.paymentStatus === 'proof_uploaded'),
    [sessions]
  );

  const hotLeads = useMemo(
    () =>
      sessions
        .filter((s) => s.contactCaptured && s.paymentStatus === 'unpaid')
        .slice(0, 6),
    [sessions]
  );

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = sessions.filter((s) => {
      if (userFilter === 'paid' && s.paymentStatus !== 'paid' && s.paymentStatus !== 'proof_uploaded') {
        return false;
      }
      if (userFilter === 'leads' && !(s.contactCaptured && s.paymentStatus === 'unpaid')) {
        return false;
      }
      if (userFilter === 'flagged' && !s.adminFlag) {
        return false;
      }
      if (
        userFilter === 'dropped_final' &&
        !(
          s.paymentStatus === 'unpaid' &&
          (s.maxVisitedStep === 'final_commitment' || s.funnelStep === 'final_commitment')
        )
      ) {
        return false;
      }
      if (!q) return true;
      const hay = [
        s.ownerName,
        s.projectTitle,
        s.notifContact,
        s.notifDisplay,
        s.referenceCode,
        s.visitorCountry,
        s.lastEventName,
        s.adminNotes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    const sorted = [...list];
    if (sortMode === 'furthest') {
      sorted.sort(
        (a, b) =>
          getFurthestStepRank(b.maxVisitedStep || b.funnelStep) -
          getFurthestStepRank(a.maxVisitedStep || a.funnelStep)
      );
    } else if (sortMode === 'events') {
      sorted.sort((a, b) => (b.eventCount || 0) - (a.eventCount || 0));
    } else if (sortMode === 'amount') {
      sorted.sort((a, b) => (b.amountNgn || 0) - (a.amountNgn || 0));
    } else {
      sorted.sort((a, b) => {
        const tA = new Date(a.updatedAt || a.createdAt).getTime();
        const tB = new Date(b.updatedAt || b.createdAt).getTime();
        return tB - tA;
      });
    }
    return sorted;
  }, [sessions, userFilter, searchQuery, sortMode]);

  const leadEngineerName = String(configState.lead_engineer_name || 'Victor Ogazie');

  const jumpToUsers = (filter: UserFilter) => {
    setUserFilter(filter);
    setActiveTab('users');
  };

  const jumpToWipeSettings = () => {
    setActiveTab('settings');
    window.setTimeout(() => {
      const el = document.getElementById('admin-wipe-confirm-input');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  // ---------- Auth Gate ----------
  if (authChecking) {
    return (
      <div className="adm-auth-wrap">
        <div className="adm-auth-card">
          <div className="adm-auth-mark">AX</div>
          <h1 className="adm-auth-title">Aliax Admin</h1>
          <div className="adm-loading" role="status" aria-live="polite" style={{ padding: '16px 0' }}>
            <span className="adm-spin" aria-hidden="true" />
            <span>Restoring admin session…</span>
          </div>
        </div>
      </div>
    );
  }

  if (!passcode) {
    return (
      <div className="adm-auth-wrap">
        <div className="adm-auth-card">
          <div className="adm-auth-mark">AX</div>
          <h1 className="adm-auth-title">Aliax Admin</h1>
          <p className="adm-auth-sub">
            Enter your admin passcode to monitor users, proofs, leads, Stage-1 prototypes, and settings.
          </p>
          <form
            onSubmit={(e) => void handleLoginSubmit(e)}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <label htmlFor="admin-passcode-input" className="adm-sr-only">
              Admin passcode
            </label>
            <input
              id="admin-passcode-input"
              type="password"
              className="adm-auth-input"
              placeholder="Enter admin passcode"
              autoComplete="current-password"
              value={passInput}
              disabled={loggingIn}
              onChange={(e) => setPassInput(e.target.value)}
            />
            {authError && (
              <div className="adm-auth-error" role="alert">
                {authError}
              </div>
            )}
            <button
              id="admin-login-btn"
              type="submit"
              className="adm-auth-btn"
              disabled={loggingIn || !passInput.trim()}
            >
              {loggingIn ? (
                <>
                  <Loader2 size={16} style={{ animation: 'admSpin 0.8s linear infinite' }} />
                  <span>Verifying Passcode…</span>
                </>
              ) : (
                <>
                  <Lock size={16} />
                  <span>Unlock Command Center</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const pageMeta = PAGE_TITLES[activeTab];

  return (
    <div className="adm-shell">
      {/* Sticky Compact Top Header */}
      <header className="adm-header">
        <div className="adm-header-inner">
          <div className="adm-brand">
            <div className="adm-brand-mark">AX</div>
            <div className="adm-brand-text">
              <div className="adm-brand-title">Aliax Admin</div>
              <div className="adm-brand-sub">
                <span
                  aria-label={keyStatus.openRouter ? 'OpenRouter connected' : 'OpenRouter fallback'}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: keyStatus.openRouter ? '#10b981' : '#d97706',
                    }}
                  />
                  OR
                </span>
                {' · '}
                <span
                  aria-label={keyStatus.korapaySecret ? 'Korapay live' : 'Korapay demo'}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: keyStatus.korapaySecret ? '#10b981' : '#d97706',
                    }}
                  />
                  KP
                </span>
              </div>
            </div>
          </div>

          <div className="adm-header-actions">
            <button
              id="admin-refresh-btn"
              type="button"
              className="adm-icon-btn"
              aria-label="Refresh data"
              title="Refresh data"
              onClick={() => void loadOverview(passcode)}
              disabled={loading}
            >
              <RefreshCw size={17} className={loading ? 'adm-spin' : undefined} />
            </button>
            <button
              id="admin-open-wipe-btn"
              type="button"
              className="adm-icon-btn adm-icon-btn--danger"
              aria-label="Clear data settings"
              title="Clear user data"
              onClick={jumpToWipeSettings}
            >
              <Trash2 size={17} />
            </button>
            <Link
              to="/"
              className="adm-icon-btn"
              aria-label="Open live funnel"
              title="Open live funnel"
            >
              <ExternalLink size={17} />
            </Link>
            <button
              id="admin-logout-btn"
              type="button"
              className="adm-icon-btn"
              aria-label="Lock and logout"
              title="Lock dashboard"
              onClick={handleLogout}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="adm-main">
        <div className="adm-page-head">
          <h1 className="adm-page-title">{pageMeta.title}</h1>
          <p className="adm-page-sub">{pageMeta.sub}</p>
        </div>

        {adminNoticeMsg && (
          <div
            className={`adm-banner ${adminNoticeIsError ? 'adm-banner--err' : 'adm-banner--ok'}`}
            role={adminNoticeIsError ? 'alert' : 'status'}
          >
            <span>{adminNoticeMsg}</span>
            <button
              type="button"
              className="adm-banner-close"
              aria-label="Dismiss notice"
              onClick={() => setAdminNoticeMsg('')}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {loading && !metrics ? (
          <div className="adm-loading">
            <Loader2 size={22} className="adm-spin" />
            <span>Loading live funnel telemetry…</span>
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <AdminOverviewView
                metrics={metrics}
                funnelDropoff={funnelDropoff}
                hotLeads={hotLeads}
                pendingProofs={pendingProofs}
                inquiryCount={inquiries.length}
                leadEngineerName={leadEngineerName}
                onOpenSession={(id) => void openDetail(id, 'dossier')}
                onJumpToUsers={jumpToUsers}
                onJumpToInquiries={() => setActiveTab('inquiries')}
              />
            )}

            {activeTab === 'users' && (
              <AdminUsersView
                sessions={filteredSessions}
                selectedId={selectedId}
                filter={userFilter}
                onFilterChange={setUserFilter}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                sortMode={sortMode}
                onSortChange={setSortMode}
                counts={filterCounts}
                leadEngineerName={leadEngineerName}
                onSelectSession={(id) => void openDetail(id)}
                onQuickDelete={handleQuickDeleteSession}
              />
            )}

            {activeTab === 'inquiries' && (
              <AdminInquiriesView
                inquiries={inquiries}
                leadEngineerName={leadEngineerName}
                onOpenSession={(id) => void openDetail(id, 'dossier')}
              />
            )}

            {activeTab === 'settings' && (
              <AdminSettingsView
                configState={configState}
                onConfigChange={handleConfigChange}
                savingSettings={savingSettings}
                settingsMsg={settingsMsg}
                onSaveConfig={handleSaveConfig}
                audioFile={audioFile}
                onAudioFileChange={setAudioFile}
                uploadingAudio={uploadingAudio}
                onUploadAudio={handleUploadCustomAudio}
                wipeConfirmText={wipeConfirmText}
                onWipeConfirmChange={setWipeConfirmText}
                wipingAllData={wipingAllData}
                onWipeAllData={() => void handleWipeAllUserData()}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Nav / Desktop Left Sidebar Rail */}
      <nav className="adm-bottom-nav" aria-label="Admin navigation">
        <div className="adm-desktop-nav-head">
          <div className="adm-brand-mark">AX</div>
          <div className="adm-brand-text">
            <div className="adm-brand-title">Aliax Admin</div>
            <div className="adm-brand-sub">Command Center</div>
          </div>
        </div>

        <button
          id="admin-nav-overview"
          type="button"
          className={`adm-nav-item ${activeTab === 'overview' ? 'is-active' : ''}`}
          aria-current={activeTab === 'overview' ? 'page' : undefined}
          onClick={() => setActiveTab('overview')}
        >
          <span className="adm-nav-icon">
            <Activity size={20} />
          </span>
          <span className="adm-nav-label">Overview</span>
        </button>

        <button
          id="admin-nav-users"
          type="button"
          className={`adm-nav-item ${activeTab === 'users' ? 'is-active' : ''}`}
          aria-current={activeTab === 'users' ? 'page' : undefined}
          onClick={() => setActiveTab('users')}
        >
          <span className="adm-nav-icon">
            <Users size={20} />
            {sessions.length > 0 && (
              <span className="adm-nav-badge">{sessions.length}</span>
            )}
          </span>
          <span className="adm-nav-label">Users</span>
        </button>

        <button
          id="admin-nav-inquiries"
          type="button"
          className={`adm-nav-item ${activeTab === 'inquiries' ? 'is-active' : ''}`}
          aria-current={activeTab === 'inquiries' ? 'page' : undefined}
          onClick={() => setActiveTab('inquiries')}
        >
          <span className="adm-nav-icon">
            <Inbox size={20} />
            {inquiries.length > 0 && (
              <span className="adm-nav-badge">{inquiries.length}</span>
            )}
          </span>
          <span className="adm-nav-label">Inbox</span>
        </button>

        <button
          id="admin-nav-settings"
          type="button"
          className={`adm-nav-item ${activeTab === 'settings' ? 'is-active' : ''}`}
          aria-current={activeTab === 'settings' ? 'page' : undefined}
          onClick={() => setActiveTab('settings')}
        >
          <span className="adm-nav-icon">
            <Settings size={20} />
          </span>
          <span className="adm-nav-label">Settings</span>
        </button>
      </nav>

      {/* Mobile Slide-Up / Desktop Right-Docked Session Inspector Sheet */}
      <AdminSessionSheet
        selectedId={selectedId}
        detail={detail}
        loading={detailLoading}
        error={detailError}
        passcode={passcode}
        leadEngineerName={leadEngineerName}
        inspectorTab={inspectorTab}
        onInspectorTabChange={setInspectorTab}
        timelineFilter={timelineFilter}
        onTimelineFilterChange={setTimelineFilter}
        adminNotesDraft={adminNotesDraft}
        onAdminNotesChange={setAdminNotesDraft}
        savingManage={savingManage}
        manageStatusMsg={manageStatusMsg}
        manageStatusIsError={manageStatusIsError}
        onSetFlag={(flag) => void handleSetAdminFlag(flag)}
        onSaveNotes={() => void handleSaveAdminNotes()}
        engineerNotes={engineerNotes}
        onEngineerNotesChange={setEngineerNotes}
        generatingStage1={generatingStage1}
        stage1StatusMsg={stage1StatusMsg}
        onApprovePayment={() => {
          if (selectedId) void handleApprovePayment(selectedId);
        }}
        onGenerateStage1={() => void handleGenerateStage1()}
        onToggleStage1Publish={(published) => void handleToggleStage1Publish(published)}
        confirmDelete={Boolean(selectedId && confirmDeleteId === selectedId)}
        deleting={Boolean(selectedId && deletingSessionId === selectedId)}
        onRequestDelete={() => {
          if (selectedId) setConfirmDeleteId(selectedId);
        }}
        onCancelDelete={() => setConfirmDeleteId(null)}
        onConfirmDelete={() => {
          if (selectedId) void handleDeleteSession(selectedId);
        }}
        onClose={handleCloseSheet}
      />
    </div>
  );
}
