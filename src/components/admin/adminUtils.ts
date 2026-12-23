import type {
  AdminFlag,
  ProjectSessionDTO,
  ScopingMessageDTO,
  SessionForensicSummary,
  TelemetryEventDTO,
} from '../../types';
import { formatMoney } from '../../lib/stage4Pricing';

export type AdminTab = 'overview' | 'users' | 'inquiries' | 'settings';
export type UserFilter = 'all' | 'paid' | 'leads' | 'flagged' | 'dropped_final';
export type InspectorTab = 'dossier' | 'chat' | 'timeline';
export type TimelineFilter = 'all' | 'steps' | 'backoff' | 'audio_payment' | 'scrolls';
export type SortMode = 'recent' | 'furthest' | 'events' | 'amount';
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

export const ADMIN_FLAG_OPTIONS: Array<{ value: AdminFlag; label: string }> = [
  { value: '', label: 'None' },
  { value: 'vip', label: '★ VIP' },
  { value: 'follow_up', label: '⚑ Follow Up' },
  { value: 'contacted', label: '✓ Contacted' },
  { value: 'flagged', label: '⚠ Flagged' },
  { value: 'closed', label: '✓ Closed' },
];

export const ACTION_LABELS: Record<string, string> = {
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
  selected_warmup_for: 'Warm-Up 2: Audience / Help Needed',
  selected_warmup_stage: 'Warm-Up 1: Project Stage',
  selected_warmup_goal: 'Warm-Up 3: Main Goal / Code Access',
  viewed_scoping_typing_box: 'Opened Scoping Typing Box',
  brief_step1_selected: 'Brief Step 1: Project Intent',
  brief_step2_submitted: 'Brief Step 2: Idea / Project Details',
  brief_step3_selected: 'Brief Step 3: Payment / Help Focus',
  brief_step4_submitted: 'Brief Step 4: Project Name',
  pressed_brief_back: 'Stepped Back in Guided Brief',
  unlocked_preview_with_contact: 'Unlocked Preview with WhatsApp / Phone',
  toggled_nda_first: 'Toggled Confidentiality Agreement (NDA)',
  viewed_audit_brief: 'Viewed Confidential Project File',
  closed_korapay_via_back: 'Closed Korapay via Back Button',
  korapay_sdk_error: 'Korapay SDK Load/Init Error',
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
  deleted: 'Session Deleted',
  session_deleted: 'Session Deleted',
};

export const STEP_LABELS: Record<string, string> = {
  landing: 'Landing',
  scoping: 'AI Scoping',
  blueprint: 'System Blueprint',
  preview: 'Blueprint Preview',
  ownership_setup: 'Ownership Setup',
  workspace_entry: 'Project Name',
  workspace_verifying: 'Verifying Name',
  workspace_confirm: 'Confirm File',
  notif_select: 'Contact Channel',
  notif_input: 'Contact Input',
  notif_confirm: 'Confirm Contact',
  launch_timeline: 'Launch Timeline',
  budget_select: 'Budget Range',
  final_commitment: 'Final Pay Gate',
  exit_prompt: 'Exit Prompt',
  need_help: 'Help Inquiry',
  inquiry_sent: 'Inquiry Sent',
  kickoff: 'Kickoff Room',
  paid: 'Paid',
};

const STEP_RANK_ORDER: string[] = [
  'landing',
  'scoping',
  'preview',
  'blueprint',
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

export function humanizeAction(name: string): string {
  if (!name) return 'No events yet';
  if (ACTION_LABELS[name]) return ACTION_LABELS[name];
  return name
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function humanizeStep(step: string): string {
  if (!step) return 'Unknown';
  if (STEP_LABELS[step]) return STEP_LABELS[step];
  return step
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatDwellSeconds(sec: number): string {
  if (!sec || sec <= 0) return '0s';
  if (sec < 60) return `${Math.round(sec)}s`;
  const mins = Math.floor(sec / 60);
  const secs = Math.round(sec % 60);
  if (mins < 60) return `${mins}m ${secs}s`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

export function formatShortTime(ts: number, createdAt: string): string {
  const date = ts > 0 ? new Date(ts) : new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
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

export function formatEventDelta(currTs: number, prevTs: number | null): string {
  if (!prevTs || prevTs <= 0 || !currTs || currTs <= prevTs) return '';
  const diffSec = (currTs - prevTs) / 1000;
  if (diffSec < 1) return '+<1s';
  if (diffSec < 60) return `+${diffSec.toFixed(1)}s`;
  const mins = Math.floor(diffSec / 60);
  const secs = Math.round(diffSec % 60);
  return `+${mins}m${secs}s`;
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
  if (!amount) return 'Pending';
  if (currency !== 'NGN' && session.amountNgn > 0) {
    return `${formatMoney(amount, currency)} (${formatMoney(session.amountNgn, 'NGN')})`;
  }
  return formatMoney(amount, currency);
}

function deriveInitials(label: string): string {
  const cleaned = label.replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
  if (!cleaned) return 'AV';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function getUserIdentity(session: ProjectSessionDTO): {
  primary: string;
  secondary: string;
  initials: string;
} {
  const owner = (session.ownerName || '').trim();
  const title = (session.projectTitle || '').trim();
  const projectTypeLabel = session.projectType.replace(/_/g, ' ');
  if (owner && title) {
    return { primary: owner, secondary: title, initials: deriveInitials(owner) };
  }
  if (owner) {
    return { primary: owner, secondary: projectTypeLabel, initials: deriveInitials(owner) };
  }
  if (title) {
    return { primary: title, secondary: 'Owner not entered yet', initials: deriveInitials(title) };
  }
  return { primary: 'Anonymous Visitor', secondary: projectTypeLabel, initials: 'AV' };
}

export function buildWhatsAppHref(
  contact: string,
  country: string | undefined,
  message: string
): string {
  const trimmed = contact.trim();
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

export function getEventCategoryBucket(
  ev: TelemetryEventDTO
): 'steps' | 'backoff' | 'audio_payment' | 'scrolls' {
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

export function matchesTimelineFilter(ev: TelemetryEventDTO, filter: TimelineFilter): boolean {
  if (filter === 'all') return true;
  return getEventCategoryBucket(ev) === filter;
}

export function getSessionStageBadge(session: ProjectSessionDTO): {
  label: string;
  tone: BadgeTone;
} {
  if (session.paymentStatus === 'paid') {
    return { label: 'Paid', tone: 'emerald' };
  }
  if (session.paymentStatus === 'proof_uploaded') {
    return { label: 'Proof Uploaded', tone: 'amber' };
  }
  if (session.paymentStatus === 'pending_transfer') {
    return { label: 'Pending Transfer', tone: 'amber' };
  }
  const furthest = session.maxVisitedStep || session.funnelStep || '';
  if (furthest === 'final_commitment') {
    return { label: 'Dropped @ Pay Gate', tone: 'rose' };
  }
  if (session.contactCaptured) {
    return { label: 'Lead Captured', tone: 'navy' };
  }
  if (session.hasPreview) {
    return { label: 'Blueprint Ready', tone: 'navy' };
  }
  return { label: humanizeStep(furthest || 'landing'), tone: 'slate' };
}

export function getFurthestStepRank(step: string): number {
  const normalized = (step || '').trim().toLowerCase();
  if (!normalized) return -1;
  const idx = STEP_RANK_ORDER.indexOf(normalized);
  return idx >= 0 ? idx : 0;
}
