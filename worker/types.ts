import type { D1Database, R2Bucket } from '@cloudflare/workers-types';

export interface WorkerAssetFetcher {
  fetch(input: Request | string | URL): Promise<Response>;
}

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException?(): void;
}

export interface WorkerHandler<TEnv> {
  fetch(request: Request, env: TEnv, ctx: WorkerExecutionContext): Promise<Response>;
}

export interface AppEnv {
  ASSETS: WorkerAssetFetcher;
  DB: D1Database;
  MEDIA_BUCKET: R2Bucket;
  OPENROUTER_API_KEY?: string;
  KORAPAY_PUBLIC_KEY?: string;
  KORAPAY_SECRET_KEY?: string;
  ADMIN_PASSCODE?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
}

export type ProjectType = 'mobile_app' | 'website' | 'both';
export type OwnershipMode = 'managed_business_ownership' | 'direct_code_handover';
export type NotifMethod = 'whatsapp' | 'sms' | 'email';
export type PaymentStatus = 'unpaid' | 'pending_transfer' | 'proof_uploaded' | 'paid';
export type AdminFlag = '' | 'vip' | 'follow_up' | 'contacted' | 'flagged' | 'closed';

export interface TelemetryEventDTO {
  id: number;
  eventId: string;
  sessionId: string | null;
  visitorId: string;
  clientSeq: number;
  clientTs: number;
  actionName: string;
  category: string;
  step: string;
  meta: Record<string, unknown>;
  createdAt: string;
}

export interface FunnelDropoffStep {
  key: string;
  label: string;
  count: number;
  percentOfTotal: number;
  dropFromPrev: number;
}

export interface SessionForensicSummary {
  totalEvents: number;
  durationSeconds: number;
  furthestStep: string;
  lastActionName: string;
  lastActionStep: string;
  lastActionAt: string | null;
  hardwareBackCount: number;
  uiBackCount: number;
  maxScrollDepth: number;
  maxAudioProgress: number;
  tabHiddenCount: number;
}

export interface ScopingPillars {
  idea: boolean;
  actions: boolean;
  access: boolean;
  name: boolean;
}

export interface ExtractedSpec {
  businessName: string;
  projectTitle: string;
  industry: string;
  coreSummary: string;
  targetUsers: string;
  platforms: string;
  keyModules: string[];
  scopeAssuranceBadge: string;
  nigerianOperationalNotes: string[];
  scopingPillars?: ScopingPillars;
  /** 'ai' when live AI saved the pillar labels; offline fallback only trusts labels with this marker */
  scopingSource?: 'ai';
  scopingTrack?: 'new_build' | 'audit_nda';
  paymentPref?: 'online_paystack' | 'bank_transfer' | 'no_payment' | 'pins_only';
  pickNameForMe?: boolean;
}

export type BlueprintArchetype =
  | 'workspace_portal'
  | 'marketplace_store'
  | 'service_booking'
  | 'mobile_app_suite';

export type BlueprintPaletteId =
  | 'navy_gold'
  | 'orange_charcoal'
  | 'forest_emerald'
  | 'royal_amber'
  | 'crimson_slate';

export type BlueprintIconKey =
  | 'phone'
  | 'bag'
  | 'tv'
  | 'shoe'
  | 'book'
  | 'calc'
  | 'flask'
  | 'chart'
  | 'calendar'
  | 'wallet'
  | 'shield'
  | 'truck'
  | 'home'
  | 'heart'
  | 'users'
  | 'file'
  | 'cart'
  | 'grid'
  | 'check'
  | 'bolt'
  | 'building'
  | 'globe';

export interface BlueprintPillar {
  title: string;
  subtitle: string;
  tone: 'primary' | 'accent' | 'green';
}

export interface BlueprintTile {
  title: string;
  subtitle?: string;
  priceOrMeta?: string;
  badge?: string;
  icon: BlueprintIconKey;
  actionLabel?: string;
}

export interface BlueprintSystemCard {
  title: string;
  description: string;
  kind: 'action_button' | 'dual_tiles' | 'approve_reject' | 'checklist';
  accent: 'primary' | 'accent' | 'green';
  items: string[];
}

export interface BlueprintArchitecture {
  archetype: BlueprintArchetype;
  palette: BlueprintPaletteId;
  brandSubtitle: string;
  blueprintTag: string;
  domainOrWindowTitle: string;
  pillars: BlueprintPillar[];
  sidebarItems: string[];
  topActionLabel: string;
  heroHeadline: string;
  heroTags: string[];
  modeLabel: string;
  modeTabs: string[];
  subFilters: string[];
  tiles: BlueprintTile[];
  primaryCtaLabel: string;
  mobileScreen: {
    title: string;
    statusLeft: string;
    statusRight: string;
    headline: string;
    rows: Array<{ label: string; value?: string; active?: boolean }>;
    footerStatus: string;
  };
  systemCards: BlueprintSystemCard[];
}

export interface PreviewBlueprintItem {
  title: string;
  subtitle: string;
  badge: string;
  actionLabel: string;
}

export interface PreviewBlueprintView {
  id: string;
  label: string;
  headline: string;
  description: string;
  items: PreviewBlueprintItem[];
}

export interface PreviewBlueprint {
  __type: 'aliax_preview_blueprint_v1';
  brandName: string;
  tagline: string;
  accentColor: 'emerald' | 'blue' | 'amber' | 'teal' | 'rose';
  surfaceTheme: 'dark' | 'light';
  statusBadge: string;
  scopeGuarantee: string;
  heroMetric: { label: string; value: string; delta: string };
  quickStats: Array<{ label: string; value: string }>;
  views: PreviewBlueprintView[];
  primaryActionLabel: string;
  architecture?: BlueprintArchitecture;
}

export interface PlatformConfigRow {
  id: number;
  commitment_fee: number;
  standard_anchor_fee: number;
  text_gate_enabled: number;
  audio_enabled: number;
  simulated_failure_enabled: number;
  audio_url: string;
  admin_whatsapp: string;
  lead_engineer_name: string;
  company_name: string;
  cac_number: string;
  scoping_model: string;
  preview_model: string;
  reasoning_effort: string;
  ai_mode?: 'hybrid' | 'instant_only';
  korapay_public_key: string;
  fallback_bank_name: string;
  fallback_account_number: string;
  fallback_account_name: string;
  telegram_bot_token: string;
  telegram_chat_id: string;
  updated_at: string;
}

export interface PublicPlatformConfig {
  commitmentFee: number;
  standardAnchorFee: number;
  textGateEnabled: boolean;
  audioEnabled: boolean;
  simulatedFailureEnabled: boolean;
  audioUrl: string;
  adminWhatsapp: string;
  leadEngineerName: string;
  companyName: string;
  cacNumber: string;
  korapayPublicKey: string;
  hasLiveKorapayKey: boolean;
  aiUpdatesAvailable: boolean;
  fallbackBankName: string;
  fallbackAccountNumber: string;
  fallbackAccountName: string;
}

export interface ProjectSessionRow {
  id: string;
  reference_code: string;
  slug: string;
  project_type: ProjectType;
  sector_hint: string;
  visitor_country?: string;
  turn_count: number;
  readiness_percent: number;
  is_ready_for_preview: number;
  extracted_spec_json: string;
  preview_html: string;
  preview_generation_count: number;
  triggered_feature: string;
  ownership_mode: OwnershipMode | null;
  project_title: string;
  owner_name: string;
  notif_method: NotifMethod;
  notif_contact: string;
  notif_display: string;
  derived_email: string;
  contact_captured: number;
  funnel_step: string;
  max_visited_step: string;
  launch_timeline?: string;
  budget_range?: string;
  audio_qualified: number;
  payment_status: PaymentStatus;
  payment_channel: string;
  payment_currency?: string;
  payment_amount?: number;
  amount_ngn: number;
  anchor_amount_ngn: number;
  korapay_reference: string;
  proof_r2_key: string;
  proof_mime_type: string;
  stage1_prototype_html: string;
  stage1_engineer_notes: string;
  stage1_published: number;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
  visitor_id?: string;
  device_summary?: string;
  referrer_source?: string;
  admin_flag?: AdminFlag;
  admin_notes?: string;
  last_event_name?: string;
  last_event_at?: string | null;
  event_count?: number;
}

export interface ScopingMessageRow {
  id: number;
  session_id: string;
  role: 'user' | 'assistant';
  content: string;
  suggested_replies_json: string;
  created_at: string;
}

export interface PaymentTransactionRow {
  id: number;
  session_id: string;
  reference: string;
  amount_ngn: number;
  currency: string;
  status: string;
  channel: string;
  raw_payload_json: string;
  verified_at: string | null;
  created_at: string;
}

export interface ExitInquiryRow {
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

export interface TelemetryEventRow {
  id: number;
  event_id?: string;
  session_id: string | null;
  visitor_id?: string;
  client_seq?: number;
  client_ts?: number;
  action_name: string;
  category: string;
  step: string;
  meta_json: string;
  created_at: string;
}
