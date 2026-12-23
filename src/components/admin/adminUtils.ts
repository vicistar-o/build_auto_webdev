import type {
  AdminFlag,
  ProjectSessionDTO,
  ScopingMessageDTO,
  SessionForensicSummary,
  TelemetryEventDTO,
} from '../../types';
import { formatMoney } from '../../lib/stage4Pricing';

export type AdminTab = 'overview' | 'users' | 'inquiries' | 'settings';
export type UserFilter = 'all' | 'leads' | 'paid' | 'flagged' | 'reached_pay';
export type InspectorTab = 'summary' | 'journey';
export type SortMode = 'recent' | 'furthest' | 'amount';
export type BadgeTone = 'emerald' | 'amber' | 'rose' | 'navy' | 'slate';

export interface AdminTransaction {
  id: number;
  reference: string;
  amount_ngn: number;
  currency?: string;
  status: string;
  channel: string;
  created_at: string;
  verified_at: string | null;
}

export interface AdminInquiry {
  id: string;
  session_id: string | null;
  from_step: string;
  whatsapp_contact: string;
  question: string;
  price_seen: number;
  anchor_price_seen: number;
  status: string;
  created_at: string;
}

export interface AdminMetrics {
  totalSessions: number;
  previewsGenerated: number;
  contactsCaptured: number;
  proofsUploaded: number;
  paidCount: number;
  exitInquiriesCount: number;
  revenueNgn: number;
}

export interface AdminSessionDetailState {
  session: ProjectSessionDTO & { stage1PrototypeHtml?: string };
  messages: ScopingMessageDTO[];
  transactions: AdminTransaction[];
  events: TelemetryEventDTO[];
  forensicSummary: SessionForensicSummary;
}

export interface AdminKeyStatus {
  openRouter: boolean;
  korapaySecret: boolean;
}

export interface GuidedBriefSummary {
  intent: string;
  ideaText: string;
  paymentOrHelp: string;
  chosenName: string;
  extraNotes: string[];
  modules: string[];
}

export interface JourneyMilestone {
  key: string;
  label: string;
  status: 'done' | 'stopped' | 'pending';
}

export interface HumanStoryEvent {
  id: string;
  title: string;
  detail: string;
  timeLabel: string;
  gapLabel: string;
  tone: BadgeTone;
}

export const ADMIN_FLAG_OPTIONS: Array<{ value: AdminFlag; label: string }> = [
  { value: '', label: 'None' },
  { value: 'vip', label: 'VIP' },
  { value: 'follow_up', label: 'Follow Up' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'flagged', label: 'Flagged' },
  { value: 'closed', label: 'Closed' },
];

const STEP_LABELS: Record<string, string> = {
  landing: 'Home Page',
  entry: 'Home Page',
  scoping: 'Project Brief',
  building_preview: 'Drafting Preview',
  preview_ready: 'Preview Screen',
  preview: 'Preview Screen',
  blueprint: 'Preview Screen',
  ownership_setup: 'Setup Options',
  workspace_entry: 'Project Name',
  workspace_verifying: 'Creating File',
  workspace_confirm: 'Confirm File',
  notif_select: 'Contact Choice',
  notif_input: 'Phone Input',
  notif_confirm: 'Confirm Phone',
  launch_timeline: 'Timeline',
  budget_select: 'Budget',
  final_commitment: 'Payment Screen',
  exit_prompt: 'Exit Prompt',
  need_help: 'Asked a Question',
  inquiry_sent: 'Question Sent',
  kickoff: 'Kickoff Room',
  paid: 'Paid',
};

const STEP_RANK_ORDER: string[] = [
  'landing',
  'entry',
  'scoping',
  'building_preview',
  'preview',
  'blueprint',
  'preview_ready',
  'ownership_setup',
  'workspace_entry',
  'workspace_verifying',
  'workspace_confirm',
  'notif_select',
  'notif_input',
  'notif_confirm',
  'launch_timeline',
  'budget_select',
  'exit_prompt',
  'need_help',
  'inquiry_sent',
  'final_commitment',
  'paid',
  'kickoff',
];

const RAW_ACTION_LABELS: Record<string, string> = {
  viewed_landing: 'Opened the website',
  tapped_preset_card: 'Chose what to build',
  clicked_our_terms: 'Checked terms & guarantees',
  toggled_agreement_summary: 'Read written agreement summary',
  opened_project_switch_modal: 'Opened project switcher',
  clicked_continue_active_project: 'Continued previous project',
  clicked_start_fresh_project: 'Started a fresh project',
  clicked_paid_card_inspect: 'Opened their paid project',
  clicked_paid_card_whatsapp: 'Tapped WhatsApp on paid card',
  brief_step1_selected: 'Picked project goal',
  brief_step2_submitted: 'Described their project',
  brief_step3_selected: 'Chose payment or help option',
  brief_step4_submitted: 'Named their project',
  pressed_brief_back: 'Went back one step',
  toggled_nda_first: 'Switched NDA privacy mode',
  selected_warmup_stage: 'Picked project stage',
  selected_warmup_for: 'Picked who it is for',
  selected_warmup_goal: 'Picked main goal',
  submitted_scoping_answer: 'Answered a brief question',
  tapped_suggested_chip: 'Picked a quick answer',
  viewed_system_blueprint: 'Viewed their live preview',
  viewed_audit_brief: 'Viewed their confidential NDA file',
  unlocked_preview_with_contact: 'Saved WhatsApp & opened preview',
  clicked_blueprint_tab: 'Explored a preview tab',
  submitted_blueprint_edit_note: 'Added a change request / note',
  clicked_proceed_to_development: 'Tapped Proceed to build',
  selected_ownership_mode: 'Picked how we should run it',
  submitted_project_file: 'Entered project & owner name',
  confirmed_project_file: 'Confirmed project file details',
  edited_project_file: 'Edited project file details',
  selected_contact_channel: 'Picked contact method',
  submitted_contact_line: 'Entered phone number',
  confirmed_contact_line: 'Confirmed phone number',
  edited_contact_line: 'Edited phone number',
  selected_launch_timeline: 'Picked launch timeline',
  selected_budget_range: 'Picked estimated budget',
  audio_played: 'Played the voice note',
  audio_paused: 'Paused the voice note',
  audio_scrubbed: 'Skipped through the voice note',
  completed_voice_note: 'Finished listening to voice note',
  tapped_locked_cta_early: 'Tried paying before voice note finished',
  clicked_final_pay_cta: 'Tapped Pay button',
  korapay_modal_opened: 'Opened card/bank checkout',
  korapay_modal_closed: 'Closed checkout without paying',
  closed_korapay_via_back: 'Pressed Back to close checkout',
  korapay_payment_failed: 'Payment attempt failed',
  korapay_sdk_error: 'Checkout failed to load',
  korapay_currency_fallback_ngn: 'Switched checkout to NGN',
  korapay_payment_verified: 'Payment confirmed',
  toggled_bank_transfer_sheet: 'Opened bank transfer details',
  copied_bank_account: 'Copied bank account number',
  uploaded_transfer_receipt: 'Uploaded payment receipt',
  opened_exit_inquiry: 'Opened help / question box',
  submitted_exit_inquiry: 'Sent a question before leaving',
  clicked_ui_back_from_scoping: 'Tapped Back in brief',
  clicked_ui_back_from_blueprint: 'Tapped Back from preview',
  clicked_ui_back_in_modal: 'Tapped Back during setup',
  pressed_hardware_back_in_modal: 'Pressed phone Back during setup',
  pressed_hardware_back: 'Pressed phone Back button',
  tab_hidden: 'Left the tab / switched apps',
  tab_visible: 'Came back to the tab',
  page_exit: 'Closed the page',
  viewed_kickoff_room: 'Opened kickoff room',
  clicked_kickoff_share_receipt_whatsapp: 'Shared receipt on WhatsApp',
  clicked_kickoff_direct_whatsapp: 'Messaged engineer on WhatsApp',
  downloaded_receipt_png: 'Downloaded receipt image',
  clicked_open_sample_preview: 'Opened sample preview',
};

const NOISY_EVENT_NAMES = new Set([
  'scroll_depth',
  'page_hydrated_from_local',
  'viewed_scoping_chat',
  'viewed_scoping_typing_box',
  'audio_milestone',
  'toggled_saved_brief_drawer',
  'switched_kickoff_tab',
  'clicked_kickoff_back_home',
]);

export function humanizeStep(step: string): string {
  if (!step) return 'Unknown';
  const normalized = step.trim().toLowerCase();
  if (STEP_LABELS[normalized]) return STEP_LABELS[normalized];
  return step.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function humanizeAction(name: string): string {
  if (!name) return 'No activity yet';
  if (RAW_ACTION_LABELS[name]) return RAW_ACTION_LABELS[name];
  if (name.startsWith('viewed_step_')) {
    return `Opened ${humanizeStep(name.replace('viewed_step_', ''))}`;
  }
  return name.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function isAuditSession(session: ProjectSessionDTO): boolean {
  return (
    session.extractedSpec?.scopingTrack === 'audit_nda' ||
    Boolean(session.previewHtml?.includes('ALIAX_AUDIT_BRIEF'))
  );
}

export function getTrackLabel(session: ProjectSessionDTO): string {
  if (isAuditSession(session)) return 'NDA Review';
  if (session.projectType === 'mobile_app') return 'New Mobile App';
  if (session.projectType === 'website') return 'New Website';
  return 'Web + Mobile';
}

function getVisitorFallbackTitle(session: ProjectSessionDTO): string {
  if (isAuditSession(session)) return 'NDA Review Visitor';
  if (session.projectType === 'mobile_app') return 'Mobile App Visitor';
  if (session.projectType === 'website') return 'Website Visitor';
  return 'Web + App Visitor';
}

function deriveInitials(label: string): string {
  const cleaned = label.replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
  if (!cleaned) return 'V';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function getPersonDisplay(session: ProjectSessionDTO): {
  title: string;
  subtitle: string;
  initials: string;
  ideaPreview: string;
} {
  const owner = (session.ownerName || '').trim();
  const project = (session.projectTitle || session.extractedSpec?.businessName || '').trim();
  const summary = (session.extractedSpec?.coreSummary || '').trim();
  const genericTitle = /^(?:custom (?:mobile app|business website|website)|website & mobile app platform|your project|untitled project)$/i;
  const meaningfulProject = project && !genericTitle.test(project) ? project : '';

  const title = owner || meaningfulProject || getVisitorFallbackTitle(session);
  const subtitle =
    owner && meaningfulProject
      ? meaningfulProject
      : session.notifDisplay || session.notifContact || `#${session.referenceCode}`;
  const ideaPreview = summary
    ? truncateText(summary, 110)
    : session.turnCount === 0
      ? `Tapped ${getTrackLabel(session)} — left before typing`
      : '';

  return {
    title,
    subtitle,
    initials: deriveInitials(title),
    ideaPreview,
  };
}

export function getPlainStageBadge(session: ProjectSessionDTO): {
  label: string;
  tone: BadgeTone;
} {
  if (session.paymentStatus === 'paid') return { label: 'Paid', tone: 'emerald' };
  if (session.paymentStatus === 'proof_uploaded') return { label: 'Receipt Waiting', tone: 'amber' };
  if (session.paymentStatus === 'pending_transfer') return { label: 'Transfer Pending', tone: 'amber' };
  const furthest = (session.maxVisitedStep || session.funnelStep || '').toLowerCase();
  if (furthest === 'final_commitment') return { label: 'Left at Payment', tone: 'rose' };
  if (session.contactCaptured) return { label: 'WhatsApp Saved', tone: 'emerald' };
  if (session.hasPreview) return { label: 'Saw Preview', tone: 'navy' };
  if (session.turnCount > 0) return { label: 'Started Brief', tone: 'navy' };
  return { label: 'Just Started', tone: 'slate' };
}

export function formatDeviceAndSource(session: ProjectSessionDTO): string {
  const country = (session.visitorCountry || 'NG').toUpperCase() === 'NG' ? 'Nigeria' : (session.visitorCountry || '').toUpperCase();
  const device = (session.deviceSummary || '').trim();
  const rawRef = (session.referrerSource || '').trim();
  let source = '';
  if (rawRef && rawRef.toLowerCase() !== 'direct') {
    const cleanRef = rawRef.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0];
    source = `from ${cleanRef}`;
  } else if (rawRef.toLowerCase() === 'direct') {
    source = 'direct link';
  }
  return [country, device, source].filter(Boolean).join(' · ');
}

export function formatDwellSeconds(sec: number): string {
  if (!sec || sec <= 0) return 'Under 1s';
  if (sec < 60) return `${Math.round(sec)}s`;
  const mins = Math.floor(sec / 60);
  const secs = Math.round(sec % 60);
  if (mins < 60) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

export function formatShortTime(ts: number, createdAt: string): string {
  const date = ts > 0 ? new Date(ts) : new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatTimeAgo(createdAt: string): string {
  if (!createdAt) return '—';
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '—';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatPlainGap(currTs: number, prevTs: number | null): string {
  if (!prevTs || prevTs <= 0 || !currTs || currTs <= prevTs) return '';
  const diffSec = (currTs - prevTs) / 1000;
  if (diffSec < 2) return '';
  if (diffSec < 60) return `${Math.round(diffSec)}s later`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m later`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h later`;
}

export function formatFlagLabel(flag?: AdminFlag): string {
  const found = ADMIN_FLAG_OPTIONS.find((opt) => opt.value === (flag || ''));
  return found && found.value ? found.label : '';
}

export function getFlagTone(flag?: AdminFlag): BadgeTone {
  switch (flag) {
    case 'vip':
      return 'navy';
    case 'follow_up':
      return 'amber';
    case 'contacted':
      return 'emerald';
    case 'flagged':
      return 'rose';
    case 'closed':
      return 'slate';
    default:
      return 'slate';
  }
}

export function getSessionAmountDisplay(session: ProjectSessionDTO): string {
  const currency = (session.paymentCurrency || 'NGN').toUpperCase();
  const amount = session.paymentAmount > 0 ? session.paymentAmount : session.amountNgn;
  if (!amount) return '';
  if (currency !== 'NGN' && session.amountNgn > 0) {
    return `${formatMoney(amount, currency)} (${formatMoney(session.amountNgn, 'NGN')})`;
  }
  return formatMoney(amount, currency);
}

export function getFurthestStepRank(step: string): number {
  const normalized = (step || '').trim().toLowerCase();
  if (!normalized) return -1;
  const idx = STEP_RANK_ORDER.indexOf(normalized);
  return idx >= 0 ? idx : 0;
}

export function buildWhatsAppHref(
  contact: string,
  country: string | undefined,
  message: string
): string {
  const trimmed = (contact || '').trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits || trimmed.includes('@')) return '';
  const waNumber = trimmed.startsWith('+')
    ? digits
    : digits.startsWith('0')
      ? `234${digits.slice(1)}`
      : digits.startsWith('234')
        ? digits
        : !country || country.toUpperCase() === 'NG'
          ? `234${digits}`
          : digits;
  return `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
}

export function extractGuidedBrief(
  session: ProjectSessionDTO,
  messages: ScopingMessageDTO[]
): GuidedBriefSummary {
  const spec = session.extractedSpec;
  const result: GuidedBriefSummary = {
    intent: '',
    ideaText: '',
    paymentOrHelp: '',
    chosenName: '',
    extraNotes: [],
    modules: Array.isArray(spec?.keyModules) ? spec.keyModules.filter(Boolean) : [],
  };

  let lastAssistantPrompt = '';
  for (const m of messages) {
    const content = (m.content || '').trim();
    if (!content) continue;
    if (m.role === 'assistant') {
      lastAssistantPrompt = content.toLowerCase();
      continue;
    }

    if (lastAssistantPrompt.includes('what are you looking to do')) {
      result.intent = content;
    } else if (
      lastAssistantPrompt.includes('tell us what you want to build') ||
      lastAssistantPrompt.includes('what needs fixing') ||
      lastAssistantPrompt.includes('what should this')
    ) {
      result.ideaText = result.ideaText ? `${result.ideaText}\n${content}` : content;
    } else if (
      lastAssistantPrompt.includes('will people pay') ||
      lastAssistantPrompt.includes('what do you need help with')
    ) {
      result.paymentOrHelp = content;
    } else if (lastAssistantPrompt.includes('what name should appear')) {
      result.chosenName = content;
    } else if (result.ideaText || lastAssistantPrompt.includes('saved') || lastAssistantPrompt.includes('note')) {
      result.extraNotes.push(content);
    } else if (!result.ideaText) {
      result.ideaText = content;
    } else {
      result.extraNotes.push(content);
    }
  }

  if (!result.ideaText && spec?.coreSummary) {
    result.ideaText = spec.coreSummary;
  }
  if (!result.chosenName && spec?.businessName) {
    result.chosenName = spec.businessName;
  }
  return result;
}

export function buildMilestones(
  session: ProjectSessionDTO,
  events: TelemetryEventDTO[]
): JourneyMilestone[] {
  const hasVoiceDone =
    session.audioQualified || events.some((e) => e.actionName === 'completed_voice_note');
  const hasSetup =
    Boolean(session.ownershipMode) ||
    getFurthestStepRank(session.maxVisitedStep || session.funnelStep) >=
      getFurthestStepRank('ownership_setup');
  const hasPaidOrProof =
    session.paymentStatus === 'paid' || session.paymentStatus === 'proof_uploaded';
  const hasBrief =
    session.turnCount > 0 ||
    session.hasPreview ||
    events.some((e) => e.actionName === 'brief_step2_submitted');

  const flags = [
    { key: 'started', label: 'Started', done: true },
    { key: 'brief', label: 'Brief', done: hasBrief },
    { key: 'preview', label: isAuditSession(session) ? 'NDA File' : 'Preview', done: session.hasPreview },
    { key: 'whatsapp', label: 'WhatsApp', done: session.contactCaptured },
    { key: 'setup', label: 'Setup', done: hasSetup },
    { key: 'voice', label: 'Voice Note', done: hasVoiceDone },
    { key: 'paid', label: session.paymentStatus === 'proof_uploaded' ? 'Receipt' : 'Paid', done: hasPaidOrProof },
  ];

  let markedStopped = false;
  return flags.map((item) => {
    if (item.done) return { key: item.key, label: item.label, status: 'done' };
    if (!markedStopped && !hasPaidOrProof) {
      markedStopped = true;
      return { key: item.key, label: item.label, status: 'stopped' };
    }
    return { key: item.key, label: item.label, status: 'pending' };
  });
}

export function buildJourneyHeadline(
  session: ProjectSessionDTO,
  summary: SessionForensicSummary | null
): string {
  const who = session.ownerName?.trim() || 'This visitor';
  const dwell = summary && summary.durationSeconds > 0 ? ` and spent ${formatDwellSeconds(summary.durationSeconds)}` : '';
  const source = formatDeviceAndSource(session);
  const fromPart = source ? ` (${source})` : '';

  if (session.paymentStatus === 'paid') {
    return `${who} completed the flow${dwell} and paid${fromPart}.`;
  }
  if (session.paymentStatus === 'proof_uploaded') {
    return `${who} uploaded a transfer receipt${dwell} and is waiting for your approval${fromPart}.`;
  }
  const furthest = (session.maxVisitedStep || session.funnelStep || '').toLowerCase();
  if (furthest === 'final_commitment') {
    return `${who} reached the payment screen${dwell} but didn't pay yet${fromPart}.`;
  }
  if (session.contactCaptured && !session.ownershipMode) {
    return `${who} gave their WhatsApp to view the preview${dwell}, then paused before project setup${fromPart}.`;
  }
  if (session.contactCaptured) {
    return `${who} saved their WhatsApp${dwell} and got as far as ${humanizeStep(furthest)}${fromPart}.`;
  }
  if (session.hasPreview) {
    return `${who} reached the preview screen${dwell} without entering a phone number${fromPart}.`;
  }
  if (session.turnCount === 0) {
    return `${who} tapped ${getTrackLabel(session)}${dwell} and left before finishing the brief${fromPart}.`;
  }
  return `${who} got as far as ${humanizeStep(furthest)}${dwell}${fromPart}.`;
}

function extractHumanDetail(ev: TelemetryEventDTO): string {
  const m = ev.meta && typeof ev.meta === 'object' && !Array.isArray(ev.meta) ? ev.meta : {};
  const str = (key: string) => {
    const val = m[key];
    return typeof val === 'string' && val.trim() ? val.trim() : '';
  };

  switch (ev.actionName) {
    case 'tapped_preset_card':
      return str('label') || str('projectType').replace(/_/g, ' ');
    case 'brief_step1_selected':
      return str('intent') || str('choice') || str('label');
    case 'brief_step2_submitted': {
      const len = m['length'];
      return typeof len === 'number' && len > 0 ? `${len} characters typed` : '';
    }
    case 'brief_step3_selected':
      return str('choice') || str('paymentPref') || str('label');
    case 'brief_step4_submitted':
      return m['pickNameForMe'] ? 'Asked us to invent a working name' : str('brandName');
    case 'toggled_nda_first':
      return m['enabled'] === true || m['active'] === true ? 'Turned NDA mode on' : m['enabled'] === false || m['active'] === false ? 'Switched back to free preview' : '';
    case 'unlocked_preview_with_contact':
      return str('track') === 'audit_nda' ? 'Opened confidential NDA file' : 'Opened live preview';
    case 'clicked_blueprint_tab':
      return str('feature') || str('tab');
    case 'selected_ownership_mode':
      return str('mode') === 'direct_code_handover' ? 'Hand over files to run myself' : str('mode') === 'managed_business_ownership' ? 'Build & manage everything for me' : '';
    case 'selected_launch_timeline':
      return str('timeline') || str('value');
    case 'selected_budget_range':
      return str('budget') || str('value');
    case 'korapay_payment_failed':
      return str('reason') || str('message');
    case 'clicked_ui_back_from_blueprint':
    case 'pressed_hardware_back':
      return str('fromStage') && str('toStage') ? `${humanizeStep(str('fromStage'))} → ${humanizeStep(str('toStage'))}` : '';
    default:
      return '';
  }
}

function getStoryTone(actionName: string): BadgeTone {
  if (
    actionName.includes('paid') ||
    actionName.includes('verified') ||
    actionName.includes('unlocked_preview') ||
    actionName.includes('uploaded_transfer') ||
    actionName === 'completed_voice_note'
  ) {
    return 'emerald';
  }
  if (
    actionName.includes('failed') ||
    actionName.includes('closed_korapay') ||
    actionName.includes('korapay_modal_closed') ||
    actionName.includes('korapay_sdk_error') ||
    actionName === 'page_exit'
  ) {
    return 'rose';
  }
  if (
    actionName.includes('back') ||
    actionName === 'tab_hidden' ||
    actionName.includes('exit_inquiry')
  ) {
    return 'amber';
  }
  return 'navy';
}

export function buildHumanStory(events: TelemetryEventDTO[]): {
  story: HumanStoryEvent[];
  rawEvents: TelemetryEventDTO[];
} {
  const sorted = [...events].sort((a, b) => {
    if (a.clientTs && b.clientTs && a.clientTs !== b.clientTs) return a.clientTs - b.clientTs;
    if (a.clientSeq && b.clientSeq && a.clientSeq !== b.clientSeq) return a.clientSeq - b.clientSeq;
    return a.id - b.id;
  });

  const meaningful = sorted.filter((ev) => {
    if (NOISY_EVENT_NAMES.has(ev.actionName)) return false;
    if (ev.actionName.startsWith('viewed_step_')) return false;
    return true;
  });

  const story: HumanStoryEvent[] = [];
  let prevTs: number | null = null;
  for (const ev of meaningful) {
    const title = humanizeAction(ev.actionName);
    const detail = extractHumanDetail(ev);
    const gapLabel = formatPlainGap(ev.clientTs, prevTs);
    if (ev.clientTs > 0) prevTs = ev.clientTs;

    // Collapse back-to-back identical events with no detail (e.g. double taps / duplicate pings)
    const prev = story[story.length - 1];
    if (prev && prev.title === title && prev.detail === detail && !gapLabel) {
      continue;
    }

    story.push({
      id: `${ev.id}-${ev.eventId}`,
      title,
      detail,
      timeLabel: formatShortTime(ev.clientTs, ev.createdAt),
      gapLabel,
      tone: getStoryTone(ev.actionName),
    });
  }

  return { story, rawEvents: sorted };
}
