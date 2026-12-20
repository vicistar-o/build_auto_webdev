import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  ExternalLink,
  Eye,
  FileText,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  Navigation,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AdminFlag,
  FunnelDropoffStep,
  ProjectSessionDTO,
  ScopingMessageDTO,
  SessionForensicSummary,
  TelemetryEventDTO,
} from '../types';
import { formatMoney } from '../lib/stage4Pricing';
import {
  approveAdminPayment,
  clearAllAdminData,
  deleteAdminSession,
  fetchAdminOverview,
  fetchAdminSessionDetail,
  generateAdminStage1,
  updateAdminConfig,
  updateAdminSessionManage,
  updateAdminStage1Publish,
  uploadAdminAudio,
} from '../lib/api';

type AdminTab =
  | 'all'
  | 'paid'
  | 'leads'
  | 'flagged'
  | 'dropped_final'
  | 'inquiries'
  | 'settings';

type InspectorSubTab = 'timeline' | 'dossier' | 'chat';
type TimelineFilter = 'all' | 'steps' | 'backoff' | 'audio_payment' | 'scrolls';

interface AdminTransaction {
  id: number;
  reference: string;
  amount_ngn: number;
  currency?: string;
  status: string;
  channel: string;
  created_at: string;
  verified_at: string | null;
}

interface AdminSessionDetailState {
  session: ProjectSessionDTO & { stage1PrototypeHtml?: string };
  messages: ScopingMessageDTO[];
  transactions: AdminTransaction[];
  events: TelemetryEventDTO[];
  forensicSummary: SessionForensicSummary;
}

const ADMIN_FLAG_OPTIONS: Array<{ value: AdminFlag; label: string }> = [
  { value: '', label: 'None' },
  { value: 'vip', label: '★ VIP' },
  { value: 'follow_up', label: '⚑ Follow Up' },
  { value: 'contacted', label: '✓ Contacted' },
  { value: 'flagged', label: '⚠ Flagged' },
  { value: 'closed', label: '✓ Closed' },
];

const ACTION_LABELS: Record<string, string> = {
  viewed_landing: 'Viewed Landing Page',
  page_hydrated_from_local: 'Resumed Local Session',
  tapped_preset_card: 'Tapped Preset / Start Project',
  clicked_our_terms: 'Opened Terms Sheet',
  toggled_agreement_summary: 'Toggled Agreement Summary',
  opened_project_switch_modal: 'Opened Active Project Switcher',
  clicked_continue_active_project: 'Continued Active Project',
  clicked_start_fresh_project: 'Started Fresh Project',
  clicked_paid_card_inspect: 'Opened Paid Project Card',
  clicked_paid_card_whatsapp: 'Tapped WhatsApp on Paid Card',
  viewed_scoping_chat: 'Entered AI Scoping Chat',
  tapped_suggested_chip: 'Tapped Suggested Reply Chip',
  submitted_scoping_answer: 'Sent Scoping Answer',
  toggled_saved_brief_drawer: 'Toggled Saved Brief Drawer',
  clicked_open_blueprint: 'Opened System Blueprint',
  clicked_ui_back_from_scoping: 'Clicked Back from Scoping',
  viewed_system_blueprint: 'Viewed System Blueprint',
  clicked_blueprint_tab: 'Switched Blueprint Tab',
  submitted_blueprint_edit_note: 'Submitted Blueprint Edit Note',
  clicked_proceed_to_development: 'Clicked Proceed to Development',
  clicked_ui_back_from_blueprint: 'Clicked Back from Blueprint',
  selected_ownership_mode: 'Selected Ownership Mode',
  submitted_project_file: 'Entered Project & Owner Name',
  confirmed_project_file: 'Confirmed Project File',
  edited_project_file: 'Edited Project File',
  selected_contact_channel: 'Selected Delivery Channel',
  submitted_contact_line: 'Submitted Contact Line',
  confirmed_contact_line: 'Confirmed Contact Line',
  edited_contact_line: 'Edited Contact Line',
  selected_launch_timeline: 'Selected Launch Timeline',
  selected_budget_range: 'Selected Budget Range',
  audio_played: 'Played Voice Note',
  audio_paused: 'Paused Voice Note',
  audio_scrubbed: 'Scrubbed Voice Note',
  audio_milestone: 'Voice Note Milestone',
  completed_voice_note: 'Completed Voice Note (100%)',
  tapped_locked_cta_early: 'Tapped Locked Pay CTA Early',
  clicked_final_pay_cta: 'Clicked Final Pay CTA',
  korapay_modal_opened: 'Opened Korapay Checkout',
  korapay_modal_closed: 'Closed Korapay Checkout',
  korapay_payment_failed: 'Korapay Payment Failed',
  korapay_currency_fallback_ngn: 'Switched Korapay Currency to NGN',
  korapay_payment_verified: 'Korapay Payment Verified',
  toggled_bank_transfer_sheet: 'Opened Bank Transfer Sheet',
  copied_bank_account: 'Copied Bank Account Number',
  uploaded_transfer_receipt: 'Uploaded Transfer Receipt',
  opened_exit_inquiry: 'Opened Exit Question Modal',
  submitted_exit_inquiry: 'Submitted Exit Question',
  clicked_ui_back_in_modal: 'Clicked UI Back in Setup',
  pressed_hardware_back_in_modal: 'Pressed Hardware Back in Setup',
  pressed_hardware_back: 'Pressed Browser/Hardware Back',
  scroll_depth: 'Scrolled Page Depth',
  tab_hidden: 'Switched Tab / Minimized App',
  tab_visible: 'Returned to Tab',
  page_exit: 'Left / Closed Page',
  viewed_kickoff_room: 'Entered Kickoff Room',
  clicked_kickoff_share_receipt_whatsapp: 'Shared Receipt on WhatsApp',
  clicked_kickoff_direct_whatsapp: 'Messaged Lead Engineer on WhatsApp',
  downloaded_receipt_png: 'Downloaded Receipt PNG',
  clicked_open_sample_preview: 'Opened Stage-1 Sample Preview',
  switched_kickoff_tab: 'Switched Kickoff Tab',
  clicked_kickoff_back_home: 'Returned Home from Kickoff',
};

function humanizeAction(actionName: string): string {
  if (!actionName) return 'No events yet';
  if (ACTION_LABELS[actionName]) return ACTION_LABELS[actionName];
  return actionName
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function humanizeStep(step: string): string {
  if (!step) return 'unknown';
  return step.replace(/_/g, ' ');
}

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '0s';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (mins < 60) return `${mins}m ${secs}s`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

function formatEventClock(ts: number, createdAt: string): string {
  const date = ts > 0 ? new Date(ts) : new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatDeltaGap(prevTs: number | null, currTs: number): string {
  if (!prevTs || prevTs <= 0 || !currTs || currTs <= prevTs) return '';
  const diffSec = (currTs - prevTs) / 1000;
  if (diffSec < 1) return '+<1s';
  if (diffSec < 60) return `+${diffSec.toFixed(1)}s`;
  const mins = Math.floor(diffSec / 60);
  const secs = Math.round(diffSec % 60);
  return `+${mins}m${secs}s`;
}

function formatFlagLabel(flag?: AdminFlag): string {
  const found = ADMIN_FLAG_OPTIONS.find((opt) => opt.value === (flag || ''));
  return found && found.value ? found.label : '';
}

function formatSessionFee(s: ProjectSessionDTO): string {
  const currency = (s.paymentCurrency || 'NGN').toUpperCase();
  const amount = s.paymentAmount > 0 ? s.paymentAmount : s.amountNgn;
  if (!amount) return 'Pending';
  if (currency !== 'NGN' && s.amountNgn > 0) {
    return `${formatMoney(amount, currency)} (${formatMoney(s.amountNgn, 'NGN')})`;
  }
  return formatMoney(amount, currency);
}

function getUserIdentity(s: ProjectSessionDTO): { primary: string; secondary: string } {
  const owner = (s.ownerName || '').trim();
  const title = (s.projectTitle || '').trim();
  if (owner && title) {
    return { primary: owner, secondary: title };
  }
  if (owner) {
    return { primary: owner, secondary: s.projectType.replace(/_/g, ' ') };
  }
  if (title) {
    return { primary: title, secondary: 'Owner not entered yet' };
  }
  return { primary: 'Anonymous Visitor', secondary: s.projectType.replace(/_/g, ' ') };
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

function getEventCategoryBucket(ev: TelemetryEventDTO): 'steps' | 'backoff' | 'audio_payment' | 'scrolls' {
  const name = ev.actionName.toLowerCase();
  const cat = (ev.category || '').toLowerCase();
  if (
    name.includes('back') ||
    name.includes('exit') ||
    name === 'tab_hidden' ||
    name === 'korapay_payment_failed' ||
    name === 'korapay_modal_closed' ||
    cat === 'dropoff' ||
    cat === 'lifecycle'
  ) {
    return 'backoff';
  }
  if (
    name.includes('audio') ||
    name.includes('voice_note') ||
    name.includes('pay') ||
    name.includes('korapay') ||
    name.includes('bank_transfer') ||
    name.includes('receipt') ||
    cat === 'audio' ||
    cat === 'payment'
  ) {
    return 'audio_payment';
  }
  if (name.includes('scroll') || cat === 'scroll') {
    return 'scrolls';
  }
  return 'steps';
}

function getEventIconAndTone(ev: TelemetryEventDTO) {
  const bucket = getEventCategoryBucket(ev);
  if (bucket === 'backoff') {
    return { cls: 'cat-backoff', Icon: AlertTriangle };
  }
  if (bucket === 'audio_payment') {
    const isAudio = ev.actionName.includes('audio') || ev.actionName.includes('voice_note');
    return { cls: isAudio ? 'cat-audio' : 'cat-payment', Icon: isAudio ? Volume2 : CreditCard };
  }
  if (bucket === 'scrolls') {
    return { cls: 'cat-scroll', Icon: ArrowDownUp };
  }
  return { cls: 'cat-navigation', Icon: Navigation };
}

export function AdminDashboard() {
  const [passcode, setPasscode] = useState(
    () => (typeof window !== 'undefined' ? window.sessionStorage.getItem('aliax_admin_passcode') || '' : '')
  );
  const [passInput, setPassInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [loading, setLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [funnelExpanded, setFunnelExpanded] = useState(true);

  const [metrics, setMetrics] = useState<{
    totalSessions: number;
    previewsGenerated: number;
    contactsCaptured: number;
    proofsUploaded: number;
    paidCount: number;
    exitInquiriesCount: number;
    revenueNgn: number;
  } | null>(null);
  const [funnelDropoff, setFunnelDropoff] = useState<FunnelDropoffStep[]>([]);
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
  const [detail, setDetail] = useState<AdminSessionDetailState | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const detailRequestIdRef = useRef(0);
  const [inspectorTab, setInspectorTab] = useState<InspectorSubTab>('timeline');
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');

  // Admin Flag & Notes state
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

  // Settings form states
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);

  const applyOverviewData = useCallback((data: Awaited<ReturnType<typeof fetchAdminOverview>>, code: string) => {
    setMetrics(data.metrics);
    setFunnelDropoff(data.funnelDropoff || []);
    setSessions(data.sessions);
    setInquiries(data.inquiries);
    setConfigState(data.config);
    setKeyStatus({
      openRouter: data.hasOpenRouterKey,
      korapaySecret: data.hasKorapaySecretKey,
    });
    window.sessionStorage.setItem('aliax_admin_passcode', code);
  }, []);

  const loadOverview = useCallback(
    async (code: string) => {
      setLoading(true);
      setAuthError('');
      try {
        const data = await fetchAdminOverview(code);
        applyOverviewData(data, code);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Login failed');
        setPasscode('');
      } finally {
        setLoading(false);
      }
    },
    [applyOverviewData]
  );

  useEffect(() => {
    if (!passcode) return;
    let active = true;
    fetchAdminOverview(passcode)
      .then((data) => {
        if (!active) return;
        applyOverviewData(data, passcode);
      })
      .catch((err) => {
        if (!active) return;
        setAuthError(err instanceof Error ? err.message : 'Login failed');
        setPasscode('');
      });
    return () => {
      active = false;
    };
  }, [passcode, applyOverviewData]);

  const openDetail = async (sessionId: string) => {
    const reqId = ++detailRequestIdRef.current;
    setSelectedId(sessionId);
    setDetailLoading(true);
    setDetailError('');
    setStage1StatusMsg('');
    setManageStatusMsg('');
    setManageStatusIsError(false);
    setInspectorTab('timeline');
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
      setDetailError(err instanceof Error ? err.message : 'Failed to load dossier');
    } finally {
      if (reqId === detailRequestIdRef.current) {
        setDetailLoading(false);
      }
    }
  };

  const handleSetAdminFlag = async (flag: AdminFlag) => {
    if (!detail || !passcode) return;
    setSavingManage(true);
    setManageStatusMsg('');
    setManageStatusIsError(false);
    try {
      const res = await updateAdminSessionManage(passcode, detail.session.id, { adminFlag: flag });
      setDetail((prev) => (prev ? { ...prev, session: { ...prev.session, ...res.session } } : null));
      setSessions((prev) => prev.map((s) => (s.id === res.session.id ? { ...s, ...res.session } : s)));
      setManageStatusIsError(false);
      setManageStatusMsg(flag ? `Flagged as ${formatFlagLabel(flag)}` : 'Flag cleared');
    } catch (err) {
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
      setManageStatusIsError(false);
      setManageStatusMsg('Admin notes saved.');
    } catch (err) {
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
      setAdminNoticeIsError(false);
      setAdminNoticeMsg(
        `Deleted #${res.deletedReferenceCode} (${res.deletedCounts.messages} messages, ${res.deletedCounts.telemetry} events${res.deletedCounts.proofDeleted ? ', receipt proof' : ''}).`
      );
    } catch (err) {
      setAdminNoticeIsError(true);
      setAdminNoticeMsg(err instanceof Error ? err.message : 'Failed to delete session');
    } finally {
      setDeletingSessionId(null);
    }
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
      setAdminNoticeIsError(false);
      setAdminNoticeMsg(
        `Cleared all user data: ${c.sessions} sessions, ${c.messages} messages, ${c.telemetry} events, ${c.payments} payments, ${c.exits} inquiries, ${c.r2Proofs} receipt proofs. Platform settings & audio kept.`
      );
    } catch (err) {
      setAdminNoticeIsError(true);
      setAdminNoticeMsg(err instanceof Error ? err.message : 'Failed to clear user data');
    } finally {
      setWipingAllData(false);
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

  const biggestBottleneck = useMemo(() => {
    if (!funnelDropoff.length) return null;
    let worst: FunnelDropoffStep | null = null;
    for (let i = 1; i < funnelDropoff.length; i += 1) {
      const step = funnelDropoff[i];
      if (step.dropFromPrev > 0 && (!worst || step.dropFromPrev > worst.dropFromPrev)) {
        worst = step;
      }
    }
    return worst;
  }, [funnelDropoff]);

  const tabCounts = useMemo(() => {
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
    return { paid, leads, flagged, droppedFinal };
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if (tab === 'paid' && s.paymentStatus !== 'paid' && s.paymentStatus !== 'proof_uploaded') {
        return false;
      }
      if (tab === 'leads' && !(s.contactCaptured && s.paymentStatus === 'unpaid')) {
        return false;
      }
      if (tab === 'flagged' && !s.adminFlag) {
        return false;
      }
      if (
        tab === 'dropped_final' &&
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
  }, [sessions, tab, searchQuery]);

  const sortedTimelineEvents = useMemo(() => {
    if (!detail?.events) return [];
    const sorted = [...detail.events].sort((a, b) => {
      if (a.clientTs !== b.clientTs) return a.clientTs - b.clientTs;
      if (a.clientSeq !== b.clientSeq) return a.clientSeq - b.clientSeq;
      return a.id - b.id;
    });
    if (timelineFilter === 'all') return sorted;
    return sorted.filter((ev) => getEventCategoryBucket(ev) === timelineFilter);
  }, [detail, timelineFilter]);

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
              Enter your admin passcode to inspect users, forensic telemetry, receipts, Stage-1 prototypes, and settings.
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

  const isSessionTab =
    tab === 'all' || tab === 'paid' || tab === 'leads' || tab === 'flagged' || tab === 'dropped_final';

  return (
    <div className="page-shell">
      <header className="site-header">
        <div className="site-header-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="brand-mark">AX</div>
            <div>
              <div className="brand-name">Aliax User &amp; Forensic Command Center</div>
              <div className="brand-sub">
                OpenRouter: {keyStatus.openRouter ? 'Connected' : 'Fallback'} · Korapay:{' '}
                {keyStatus.korapaySecret ? 'Live' : 'Demo/Receipt'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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
            <button
              id="admin-open-wipe-btn"
              type="button"
              className="btn btn-outline"
              style={{
                minHeight: 38,
                padding: '6px 12px',
                fontSize: 12,
                color: '#dc2626',
                borderColor: 'rgba(220,38,38,0.35)',
              }}
              onClick={() => setTab('settings')}
            >
              <Trash2 size={14} />
              <span>Clear Data</span>
            </button>
            <Link to="/" className="btn btn-outline" style={{ minHeight: 38, padding: '6px 12px', fontSize: 12 }}>
              Open Live Funnel
            </Link>
          </div>
        </div>
      </header>

      <div className="main-container main-container-wide">
        {adminNoticeMsg && (
          <div
            role="status"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '10px 14px',
              marginBottom: 14,
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 600,
              background: adminNoticeIsError ? 'rgba(220,38,38,0.08)' : 'rgba(5,150,105,0.1)',
              color: adminNoticeIsError ? '#b91c1c' : '#065f46',
              border: `1px solid ${adminNoticeIsError ? 'rgba(220,38,38,0.25)' : 'rgba(5,150,105,0.25)'}`,
            }}
          >
            <span>{adminNoticeMsg}</span>
            <button
              type="button"
              aria-label="Dismiss message"
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 2 }}
              onClick={() => setAdminNoticeMsg('')}
            >
              <X size={15} />
            </button>
          </div>
        )}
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

        {/* FUNNEL DROP-OFF OVERVIEW PANEL */}
        {funnelDropoff.length > 0 && (
          <section className="admin-funnel-card" aria-label="Funnel Drop-Off Overview">
            <div className="admin-funnel-header">
              <div className="admin-funnel-title-wrap">
                <Activity size={16} color="var(--navy-primary)" />
                <h2 className="admin-funnel-title">Funnel Drop-Off Overview</h2>
                {biggestBottleneck && (
                  <span className="admin-bottleneck-pill">
                    #1 Bottleneck: {biggestBottleneck.label} (-{biggestBottleneck.dropFromPrev} users)
                  </span>
                )}
              </div>
              <button
                type="button"
                className="btn btn-outline"
                style={{ minHeight: 30, padding: '3px 10px', fontSize: 11.5 }}
                onClick={() => setFunnelExpanded((v) => !v)}
              >
                {funnelExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                <span>{funnelExpanded ? 'Collapse' : 'Expand'}</span>
              </button>
            </div>

            {funnelExpanded && (
              <div className="admin-funnel-grid">
                {funnelDropoff.map((step) => {
                  const isBottleneck = biggestBottleneck?.key === step.key;
                  return (
                    <div
                      key={step.key}
                      className={`admin-funnel-step ${isBottleneck ? 'bottleneck' : ''}`}
                    >
                      <div className="admin-funnel-step-top">
                        <span className="admin-funnel-step-label">{step.label}</span>
                        <span className="admin-funnel-step-count">{step.count}</span>
                      </div>
                      <div className="admin-funnel-bar-track">
                        <div
                          className="admin-funnel-bar-fill"
                          style={{ width: `${Math.max(0, Math.min(100, step.percentOfTotal))}%` }}
                        />
                      </div>
                      <div className="admin-funnel-meta">
                        <span>{step.percentOfTotal}% of total</span>
                        {step.dropFromPrev > 0 && (
                          <span className="admin-funnel-drop-badge">-{step.dropFromPrev} drop</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        <div className="tabs-row">
          <button
            id="admin-tab-all"
            type="button"
            className={`tab-btn ${tab === 'all' ? 'active' : ''}`}
            onClick={() => setTab('all')}
          >
            All Users ({sessions.length})
          </button>
          <button
            id="admin-tab-paid"
            type="button"
            className={`tab-btn ${tab === 'paid' ? 'active' : ''}`}
            onClick={() => setTab('paid')}
          >
            Paid &amp; Receipts ({tabCounts.paid})
          </button>
          <button
            id="admin-tab-leads"
            type="button"
            className={`tab-btn ${tab === 'leads' ? 'active' : ''}`}
            onClick={() => setTab('leads')}
          >
            Captured Leads ({tabCounts.leads})
          </button>
          <button
            id="admin-tab-flagged"
            type="button"
            className={`tab-btn ${tab === 'flagged' ? 'active' : ''}`}
            onClick={() => setTab('flagged')}
          >
            Flagged / Follow-up ({tabCounts.flagged})
          </button>
          <button
            id="admin-tab-dropped-final"
            type="button"
            className={`tab-btn ${tab === 'dropped_final' ? 'active' : ''}`}
            onClick={() => setTab('dropped_final')}
          >
            Dropped at Final Review ({tabCounts.droppedFinal})
          </button>
          <button
            id="admin-tab-inquiries"
            type="button"
            className={`tab-btn ${tab === 'inquiries' ? 'active' : ''}`}
            onClick={() => setTab('inquiries')}
          >
            Exit Questions ({inquiries.length})
          </button>
          <button
            id="admin-tab-settings"
            type="button"
            className={`tab-btn ${tab === 'settings' ? 'active' : ''}`}
            onClick={() => setTab('settings')}
          >
            <Settings size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} />
            Settings &amp; Audio
          </button>
        </div>

        {loading && !metrics && <div className="card">Loading Cloudflare D1 data…</div>}

        {/* SEARCH BAR + USER LIST + FORENSIC INSPECTOR */}
        {isSessionTab && (
          <>
            <div className="admin-toolbar">
              <div className="admin-search-wrap">
                <Search size={15} className="admin-search-icon" />
                <input
                  id="admin-user-search"
                  type="text"
                  className="admin-search-input"
                  placeholder="Search owner, project, phone/email, #ALX-code, country, last action, notes…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="admin-search-clear"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 700 }}>
                Showing {filteredSessions.length} of {sessions.length} users
              </span>
            </div>

            <div className={`admin-workspace-grid ${selectedId ? 'has-detail' : ''}`}>
              <div className="admin-list-col">
                {filteredSessions.length === 0 ? (
                  <div className="card" style={{ color: 'var(--text-secondary)' }}>
                    No users match this filter or search query.
                  </div>
                ) : (
                  filteredSessions.map((s) => {
                    const identity = getUserIdentity(s);
                    const waHref = buildWhatsAppHref(
                      s.notifContact,
                      s.visitorCountry,
                      `Hello ${s.ownerName || ''}, this is ${String(configState.lead_engineer_name || 'Victor')} from Aliax Services following up on ${s.projectTitle || 'your project'} (#${s.referenceCode}).`
                    );
                    const isUrgent = /as soon as possible/i.test(s.launchTimeline || '');
                    const flagLabel = formatFlagLabel(s.adminFlag);
                    const paymentLabel =
                      s.paymentStatus === 'paid'
                        ? 'Paid'
                        : s.paymentStatus === 'proof_uploaded'
                          ? 'Receipt Uploaded'
                          : s.contactCaptured
                            ? 'Contact Saved'
                            : 'Unpaid';

                    return (
                      <div
                        key={s.id}
                        className={`admin-user-card ${selectedId === s.id ? 'selected' : ''}`}
                      >
                        <div className="admin-user-card-top">
                          <div className="admin-user-identity">
                            <div className="admin-user-name">
                              <span>{identity.primary}</span>
                              <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                                #{s.referenceCode}
                              </span>
                            </div>
                            <div className="admin-user-sub">{identity.secondary}</div>
                          </div>

                          <div className="admin-user-badges">
                            {flagLabel && s.adminFlag && (
                              <span className={`admin-flag-badge ${s.adminFlag}`}>{flagLabel}</span>
                            )}
                            <span
                              className={`status-pill ${
                                s.paymentStatus === 'paid'
                                  ? 'paid'
                                  : s.paymentStatus === 'proof_uploaded'
                                    ? 'proof'
                                    : 'lead'
                              }`}
                            >
                              {paymentLabel}
                            </span>
                          </div>
                        </div>

                        <div className="admin-user-meta-row">
                          <span>
                            <strong>{s.visitorCountry || 'NG'}</strong>
                            {s.deviceSummary ? ` · ${s.deviceSummary}` : ''}
                            {s.referrerSource ? ` · ${s.referrerSource}` : ''}
                          </span>
                          <span>
                            Contact:{' '}
                            <span className="mono">{s.notifDisplay || s.notifContact || 'Pending'}</span>
                          </span>
                          <span>
                            Fee: <strong className="mono">{formatSessionFee(s)}</strong>
                          </span>
                        </div>

                        <div className="admin-pill-row">
                          <span className={`admin-mini-pill ${s.budgetRange ? 'budget' : ''}`}>
                            Budget: {s.budgetRange || 'Pending'}
                          </span>
                          <span
                            className={`admin-mini-pill ${
                              isUrgent ? 'urgent' : s.launchTimeline ? 'timeline' : ''
                            }`}
                          >
                            Timeline: {s.launchTimeline || 'Pending'}
                          </span>
                          <span className="admin-mini-pill">
                            Step: {humanizeStep(s.maxVisitedStep || s.funnelStep)}
                          </span>
                        </div>

                        <div className="admin-user-activity">
                          <span>
                            Last: <strong>{humanizeAction(s.lastEventName || '')}</strong> ·{' '}
                            <span className="mono">{s.eventCount ?? 0} events</span>
                          </span>
                          {s.adminNotes && (
                            <span style={{ color: 'var(--navy-primary)', fontWeight: 700 }}>
                              Note: {s.adminNotes.slice(0, 42)}
                              {s.adminNotes.length > 42 ? '…' : ''}
                            </span>
                          )}
                        </div>

                        <div className="admin-user-actions">
                          <button
                            id={`inspect-session-${s.referenceCode}`}
                            type="button"
                            className="btn btn-primary"
                            style={{ minHeight: 34, padding: '5px 12px', fontSize: 12 }}
                            onClick={() => void openDetail(s.id)}
                          >
                            <Eye size={13} />
                            <span>Inspect User &amp; Timeline</span>
                          </button>
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-emerald"
                              style={{ minHeight: 34, padding: '5px 12px', fontSize: 12 }}
                            >
                              <MessageSquare size={13} />
                              <span>WhatsApp</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* FORENSIC USER DETAIL INSPECTOR */}
              {selectedId && (
                <div className="forensic-inspector">
                  {detailError && (
                    <div
                      role="alert"
                      style={{
                        marginBottom: 12,
                        padding: '10px 12px',
                        borderRadius: 8,
                        background: '#fef2f2',
                        border: '1px solid #fecaca',
                        color: '#dc2626',
                        fontSize: 12.5,
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <span>{detailError}</span>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ minHeight: 28, padding: '2px 8px', fontSize: 11 }}
                        onClick={() => {
                          setSelectedId(null);
                          setDetailError('');
                        }}
                      >
                        Close
                      </button>
                    </div>
                  )}
                  {detailLoading && (!detail || detail.session.id !== selectedId) ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 20 }}>
                      <Loader2 size={16} />
                      <span>Loading forensic telemetry &amp; dossier…</span>
                    </div>
                  ) : detail && detail.session.id === selectedId ? (
                    <>
                      <div className="forensic-header">
                        <div className="forensic-header-top">
                          <div>
                            <h2 style={{ margin: 0, fontSize: 17 }}>
                              {getUserIdentity(detail.session).primary}{' '}
                              <span className="mono" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                                #{detail.session.referenceCode}
                              </span>
                            </h2>
                            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                              {detail.session.projectTitle || 'Untitled Project'} ·{' '}
                              {detail.session.visitorCountry || 'NG'} ·{' '}
                              {detail.session.notifDisplay || detail.session.notifContact || 'No contact yet'}
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {(() => {
                              const wa = buildWhatsAppHref(
                                detail.session.notifContact,
                                detail.session.visitorCountry,
                                `Hello ${detail.session.ownerName || ''}, this is ${String(configState.lead_engineer_name || 'Victor')} from Aliax Services following up on ${detail.session.projectTitle || 'your project'} (#${detail.session.referenceCode}).`
                              );
                              return wa ? (
                                <a
                                  href={wa}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-emerald"
                                  style={{ minHeight: 32, padding: '4px 10px', fontSize: 11.5 }}
                                >
                                  <MessageSquare size={13} />
                                  <span>WhatsApp</span>
                                </a>
                              ) : null;
                            })()}
                            {confirmDeleteId === detail.session.id ? (
                              <>
                                <button
                                  id="admin-confirm-delete-session-btn"
                                  type="button"
                                  className="btn"
                                  disabled={deletingSessionId === detail.session.id}
                                  style={{
                                    minHeight: 32,
                                    padding: '4px 10px',
                                    fontSize: 11.5,
                                    background: '#dc2626',
                                    color: '#fff',
                                    border: '1px solid #dc2626',
                                  }}
                                  onClick={() => void handleDeleteSession(detail.session.id)}
                                >
                                  <Trash2 size={13} />
                                  <span>
                                    {deletingSessionId === detail.session.id ? 'Deleting…' : 'Confirm Delete'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-outline"
                                  disabled={deletingSessionId === detail.session.id}
                                  style={{ minHeight: 32, padding: '4px 10px', fontSize: 11.5 }}
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                id="admin-delete-session-btn"
                                type="button"
                                className="btn btn-outline"
                                style={{
                                  minHeight: 32,
                                  padding: '4px 10px',
                                  fontSize: 11.5,
                                  color: '#dc2626',
                                  borderColor: 'rgba(220,38,38,0.35)',
                                }}
                                onClick={() => setConfirmDeleteId(detail.session.id)}
                              >
                                <Trash2 size={13} />
                                <span>Delete</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ minHeight: 32, padding: '4px 10px', fontSize: 11.5 }}
                              onClick={() => {
                                setConfirmDeleteId(null);
                                setSelectedId(null);
                              }}
                            >
                              Close
                            </button>
                          </div>
                        </div>

                        {/* 1-CLICK ADMIN FLAGS */}
                        <div className="forensic-flag-bar">
                          {ADMIN_FLAG_OPTIONS.map((opt) => (
                            <button
                              key={opt.value || 'none'}
                              type="button"
                              disabled={savingManage}
                              className={`forensic-flag-btn ${
                                (detail.session.adminFlag || '') === opt.value ? 'active' : ''
                              }`}
                              onClick={() => void handleSetAdminFlag(opt.value)}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>

                        {/* ADMIN NOTES */}
                        <div className="forensic-notes-box">
                          <textarea
                            className="forensic-notes-textarea"
                            rows={2}
                            placeholder="Internal admin notes (e.g. called on WhatsApp, promised transfer Friday)…"
                            value={adminNotesDraft}
                            onChange={(e) => setAdminNotesDraft(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ minHeight: 38, padding: '6px 12px', fontSize: 12 }}
                            disabled={savingManage}
                            onClick={() => void handleSaveAdminNotes()}
                          >
                            Save Note
                          </button>
                        </div>
                        {manageStatusMsg && (
                          <div
                            style={{
                              fontSize: 11.5,
                              fontWeight: 700,
                              color: manageStatusIsError ? '#dc2626' : '#047857',
                              marginTop: 6,
                            }}
                          >
                            {manageStatusMsg}
                          </div>
                        )}
                      </div>

                      {/* 3 CRISP SUB-TABS */}
                      <div className="forensic-subtabs">
                        <button
                          type="button"
                          className={`forensic-subtab-btn ${inspectorTab === 'timeline' ? 'active' : ''}`}
                          onClick={() => setInspectorTab('timeline')}
                        >
                          Forensic Timeline ({detail.events.length})
                        </button>
                        <button
                          type="button"
                          className={`forensic-subtab-btn ${inspectorTab === 'dossier' ? 'active' : ''}`}
                          onClick={() => setInspectorTab('dossier')}
                        >
                          Dossier, Payments &amp; Sample Preview
                        </button>
                        <button
                          type="button"
                          className={`forensic-subtab-btn ${inspectorTab === 'chat' ? 'active' : ''}`}
                          onClick={() => setInspectorTab('chat')}
                        >
                          Scoping Chat ({detail.messages.length})
                        </button>
                      </div>

                      {/* SUB-TAB 1: FORENSIC TIMELINE */}
                      {inspectorTab === 'timeline' && (
                        <div>
                          {detail.forensicSummary && (
                            <div className="forensic-diagnosis-grid">
                              <div className="forensic-diag-card">
                                <span className="forensic-diag-label">Furthest Peak</span>
                                <span className="forensic-diag-value">
                                  {humanizeStep(detail.forensicSummary.furthestStep)}
                                </span>
                              </div>
                              <div className="forensic-diag-card">
                                <span className="forensic-diag-label">Last Action</span>
                                <span className="forensic-diag-value">
                                  {humanizeAction(detail.forensicSummary.lastActionName)}
                                </span>
                              </div>
                              <div className="forensic-diag-card">
                                <span className="forensic-diag-label">Time in Funnel</span>
                                <span className="forensic-diag-value mono">
                                  {formatDuration(detail.forensicSummary.durationSeconds)}
                                </span>
                              </div>
                              <div
                                className={`forensic-diag-card ${
                                  detail.forensicSummary.hardwareBackCount > 0 ? 'warn' : ''
                                }`}
                              >
                                <span className="forensic-diag-label">Hardware Backs</span>
                                <span className="forensic-diag-value mono">
                                  {detail.forensicSummary.hardwareBackCount}
                                </span>
                              </div>
                              <div
                                className={`forensic-diag-card ${
                                  detail.forensicSummary.uiBackCount > 0 ? 'warn' : ''
                                }`}
                              >
                                <span className="forensic-diag-label">UI Backs</span>
                                <span className="forensic-diag-value mono">
                                  {detail.forensicSummary.uiBackCount}
                                </span>
                              </div>
                              <div className="forensic-diag-card">
                                <span className="forensic-diag-label">Max Scroll</span>
                                <span className="forensic-diag-value mono">
                                  {detail.forensicSummary.maxScrollDepth}%
                                </span>
                              </div>
                              <div className="forensic-diag-card">
                                <span className="forensic-diag-label">Voice Note</span>
                                <span className="forensic-diag-value mono">
                                  {detail.forensicSummary.maxAudioProgress}%
                                </span>
                              </div>
                              <div className="forensic-diag-card">
                                <span className="forensic-diag-label">Tab Hidden</span>
                                <span className="forensic-diag-value mono">
                                  {detail.forensicSummary.tabHiddenCount}x
                                </span>
                              </div>
                            </div>
                          )}

                          <div className="forensic-filter-chips">
                            {(
                              [
                                { id: 'all', label: 'All' },
                                { id: 'steps', label: 'Steps & Decisions' },
                                { id: 'backoff', label: 'Back & Drop-off' },
                                { id: 'audio_payment', label: 'Audio & Payment' },
                                { id: 'scrolls', label: 'Scrolls' },
                              ] as const
                            ).map((chip) => (
                              <button
                                key={chip.id}
                                type="button"
                                className={`forensic-chip-btn ${timelineFilter === chip.id ? 'active' : ''}`}
                                onClick={() => setTimelineFilter(chip.id)}
                              >
                                {chip.label}
                              </button>
                            ))}
                          </div>

                          <div className="forensic-timeline">
                            {sortedTimelineEvents.length === 0 ? (
                              <div style={{ padding: 14, fontSize: 12.5, color: 'var(--text-muted)' }}>
                                No telemetry events recorded for this filter yet.
                              </div>
                            ) : (
                              sortedTimelineEvents.map((ev, idx) => {
                                const prevTs = idx > 0 ? sortedTimelineEvents[idx - 1].clientTs : null;
                                const delta = formatDeltaGap(prevTs, ev.clientTs);
                                const { cls, Icon } = getEventIconAndTone(ev);
                                const metaObj =
                                  ev.meta && typeof ev.meta === 'object' && !Array.isArray(ev.meta)
                                    ? ev.meta
                                    : {};
                                const metaEntries = Object.entries(metaObj).filter(
                                  ([, val]) => val !== undefined && val !== null && val !== ''
                                );
                                return (
                                  <div key={`${ev.id}-${ev.eventId}`} className="forensic-event-row">
                                    <span className="forensic-event-seq">#{ev.clientSeq || idx + 1}</span>
                                    <span className={`forensic-event-icon ${cls}`}>
                                      <Icon size={13} />
                                    </span>
                                    <div className="forensic-event-body">
                                      <div className="forensic-event-head">
                                        <span className="forensic-event-title">
                                          {humanizeAction(ev.actionName)}
                                        </span>
                                        <span className="forensic-event-time">
                                          <Clock size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />
                                          {formatEventClock(ev.clientTs, ev.createdAt)}
                                          {delta && <span className="forensic-event-delta">{delta}</span>}
                                        </span>
                                      </div>
                                      <div className="forensic-event-sub">
                                        {ev.step && (
                                          <span className="forensic-step-pill">{humanizeStep(ev.step)}</span>
                                        )}
                                        {metaEntries.map(([k, v]) => (
                                          <span key={k} className="forensic-meta-chip">
                                            {k}: {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                                          </span>
                                        ))}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}

                      {/* SUB-TAB 2: DOSSIER, PAYMENTS & SAMPLE PREVIEW */}
                      {inspectorTab === 'dossier' && (
                        <div>
                          <div className="forensic-dossier-grid">
                            <div>
                              <span className="forensic-diag-label">Owner</span>
                              <strong>{detail.session.ownerName || 'Not entered'}</strong>
                            </div>
                            <div>
                              <span className="forensic-diag-label">Project</span>
                              <strong>{detail.session.projectTitle || detail.session.projectType}</strong>
                            </div>
                            <div>
                              <span className="forensic-diag-label">Geo</span>
                              <strong>{detail.session.visitorCountry || 'NG'}</strong>
                            </div>
                            <div>
                              <span className="forensic-diag-label">Device</span>
                              <strong>{detail.session.deviceSummary || 'Unknown'}</strong>
                            </div>
                            <div>
                              <span className="forensic-diag-label">Source</span>
                              <strong>{detail.session.referrerSource || 'direct'}</strong>
                            </div>
                            <div>
                              <span className="forensic-diag-label">Delivery Line</span>
                              <strong className="mono">
                                {detail.session.notifDisplay || detail.session.notifContact || 'Pending'}
                              </strong>
                            </div>
                            <div>
                              <span className="forensic-diag-label">Budget Range</span>
                              <strong style={{ color: detail.session.budgetRange ? '#047857' : 'var(--text-secondary)' }}>
                                {detail.session.budgetRange || 'Not selected'}
                              </strong>
                            </div>
                            <div>
                              <span className="forensic-diag-label">Launch Timeline</span>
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
                              <span className="forensic-diag-label">
                                Fee ({detail.session.paymentStatus})
                              </span>
                              <strong className="mono">{formatSessionFee(detail.session)}</strong>
                            </div>
                          </div>

                          {/* Payment Transactions */}
                          {detail.transactions.length > 0 && (
                            <div style={{ marginBottom: 14 }}>
                              <strong style={{ fontSize: 12.5, display: 'block', marginBottom: 6 }}>
                                Payment Transactions ({detail.transactions.length})
                              </strong>
                              <div className="forensic-tx-list">
                                {detail.transactions.map((tx) => {
                                  const isSuccess = tx.status === 'success' || tx.status === 'paid';
                                  const isFailed = tx.status === 'failed';
                                  const txCurrency =
                                    (tx.currency || detail.session.paymentCurrency || 'NGN').toUpperCase();
                                  return (
                                    <div key={tx.id} className="forensic-tx-row">
                                      <div>
                                        <strong className="mono">{tx.reference}</strong>
                                        <span style={{ marginLeft: 8, color: 'var(--text-muted)' }}>
                                          {tx.channel}
                                        </span>
                                      </div>
                                      <div>
                                        <strong className="mono">
                                          {formatMoney(Number(tx.amount_ngn || 0), txCurrency)}
                                        </strong>
                                        <span
                                          className={`status-pill ${isSuccess ? 'paid' : 'proof'}`}
                                          style={
                                            isFailed
                                              ? {
                                                  marginLeft: 8,
                                                  background: '#fef2f2',
                                                  color: '#dc2626',
                                                  borderColor: '#fecaca',
                                                }
                                              : { marginLeft: 8 }
                                          }
                                        >
                                          {tx.status}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Receipt Proof & Approve */}
                          {detail.session.proofUrl && (
                            <div
                              style={{
                                marginBottom: 14,
                                padding: 12,
                                borderRadius: 12,
                                background: 'var(--amber-soft)',
                                border: '1px solid var(--amber-border)',
                              }}
                            >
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

                          {/* 1-Click Stage-1 Working Prototype Builder (100% Preserved) */}
                          <div style={{ padding: 14, borderRadius: 14, background: 'var(--bg-subtle)' }}>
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
                        </div>
                      )}

                      {/* SUB-TAB 3: SCOPING CHAT */}
                      {inspectorTab === 'chat' && (
                        <div>
                          <strong style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                            <FileText size={14} />
                            <span>AI Scoping Transcript ({detail.messages.length} messages)</span>
                          </strong>
                          <div className="forensic-chat-list">
                            {detail.messages.length === 0 ? (
                              <div style={{ color: 'var(--text-muted)' }}>No scoping messages yet.</div>
                            ) : (
                              detail.messages.map((m) => (
                                <div key={m.id} className={`forensic-chat-msg ${m.role}`}>
                                  <strong style={{ color: m.role === 'user' ? 'var(--navy-primary)' : '#047857' }}>
                                    {m.role === 'user' ? 'CLIENT' : 'ARCHITECT'}:
                                  </strong>{' '}
                                  <span>{m.content}</span>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  ) : null}
                </div>
              )}
            </div>
          </>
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

        {/* PLATFORM SETTINGS & AUDIO UPLOAD (100% INTACT) */}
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
                    list="openrouter-model-presets"
                    className="admin-input mono"
                    value={configState.scoping_model ?? 'openai/gpt-oss-20b'}
                    placeholder="openai/gpt-oss-20b"
                    onChange={(e) => setConfigState((p) => ({ ...p, scoping_model: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="field-label" style={{ display: 'block', marginBottom: 4 }}>Preview / Blueprint Model</label>
                  <input
                    list="openrouter-model-presets"
                    className="admin-input mono"
                    value={configState.preview_model ?? 'openai/gpt-oss-20b'}
                    placeholder="openai/gpt-oss-20b"
                    onChange={(e) => setConfigState((p) => ({ ...p, preview_model: e.target.value }))}
                  />
                  <datalist id="openrouter-model-presets">
                    <option value="openai/gpt-oss-20b">openai/gpt-oss-20b (Recommended Default)</option>
                    <option value="google/gemini-2.5-flash-lite">google/gemini-2.5-flash-lite</option>
                    <option value="google/gemini-3.8-flash">google/gemini-3.8-flash</option>
                  </datalist>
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
                Current audio URL: <code className="mono">{String(configState.audio_url || '/audio/final-cta-ng.mp3')}</code>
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

            <div
              className="card"
              style={{ borderColor: 'rgba(220,38,38,0.35)', background: 'rgba(220,38,38,0.03)' }}
            >
              <h3 style={{ marginTop: 0, fontSize: 16, color: '#b91c1c', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Trash2 size={16} />
                <span>Danger Zone — Clear All User-Generated Data</span>
              </h3>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 0, lineHeight: 1.5 }}>
                Permanently deletes every <strong>session</strong>, <strong>chat message</strong>,{' '}
                <strong>telemetry event</strong> (including pre-session landing visits),{' '}
                <strong>payment record</strong>, <strong>exit inquiry</strong>, and uploaded{' '}
                <strong>receipt proof</strong> in R2. Your <strong>platform settings</strong>,{' '}
                <strong>admin passcode</strong>, and <strong>uploaded voice-note MP3s</strong> are kept safe.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                <input
                  id="admin-wipe-confirm-input"
                  className="admin-input mono"
                  style={{ maxWidth: 220 }}
                  placeholder="Type DELETE to unlock"
                  value={wipeConfirmText}
                  onChange={(e) => setWipeConfirmText(e.target.value)}
                />
                <button
                  id="admin-wipe-all-btn"
                  type="button"
                  className="btn"
                  disabled={wipingAllData || wipeConfirmText.trim().toUpperCase() !== 'DELETE'}
                  style={{
                    background: wipeConfirmText.trim().toUpperCase() === 'DELETE' ? '#dc2626' : '#fca5a5',
                    color: '#fff',
                    border: 'none',
                  }}
                  onClick={() => void handleWipeAllUserData()}
                >
                  <Trash2 size={15} />
                  <span>{wipingAllData ? 'Wiping…' : 'Clear All User Data'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
