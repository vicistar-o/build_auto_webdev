export type ProjectType = 'mobile_app' | 'website' | 'both';

export type WarmupStep = 1 | 2 | 3 | 'typing';
export type BriefStep = 1 | 2 | 3 | 4;
export type ScopingTrack = 'new_build' | 'audit_nda';

export interface GuidedBriefDraft {
  step: BriefStep;
  intent: string;
  ideaText: string;
  paymentOrGoal: string;
  brandName: string;
  scopingTrack: ScopingTrack;
  isExistingProject: boolean;
}

export interface WarmupAnswers {
  step: WarmupStep;
  forWho: string;
  stage: string;
  goal: string;
  track?: ScopingTrack;
  ndaFirst?: boolean;
}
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

export type CommitmentStep =
  | 'ownership_setup'
  | 'workspace_entry'
  | 'workspace_verifying'
  | 'workspace_confirm'
  | 'notif_select'
  | 'notif_input'
  | 'notif_confirm'
  | 'launch_timeline'
  | 'budget_select'
  | 'final_commitment'
  | 'exit_prompt'
  | 'need_help'
  | 'inquiry_sent';

export type ExitView = 'none' | 'exit_prompt' | 'need_help' | 'inquiry_sent';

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
  scopingSource?: 'ai';
  scopingTrack?: ScopingTrack;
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
  aiUpdatesAvailable?: boolean;
  fallbackBankName: string;
  fallbackAccountNumber: string;
  fallbackAccountName: string;
}

export interface ProjectSessionDTO {
  id: string;
  referenceCode: string;
  slug: string;
  projectType: ProjectType;
  sectorHint: string;
  visitorCountry?: string;
  turnCount: number;
  readinessPercent: number;
  isReadyForPreview: boolean;
  extractedSpec: ExtractedSpec;
  previewHtml: string;
  previewBlueprint: PreviewBlueprint | null;
  hasPreview: boolean;
  previewGenerationCount: number;
  triggeredFeature: string;
  ownershipMode: OwnershipMode | null;
  projectTitle: string;
  ownerName: string;
  notifMethod: NotifMethod;
  notifContact: string;
  notifDisplay: string;
  derivedEmail: string;
  contactCaptured: boolean;
  funnelStep: string;
  maxVisitedStep: string;
  launchTimeline: string;
  budgetRange: string;
  audioQualified: boolean;
  paymentStatus: PaymentStatus;
  paymentChannel: string;
  paymentCurrency: string;
  paymentAmount: number;
  amountNgn: number;
  anchorAmountNgn: number;
  korapayReference: string;
  proofUrl: string;
  stage1Published: boolean;
  hasStage1Prototype: boolean;
  stage1EngineerNotes: string;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
  visitorId?: string;
  deviceSummary?: string;
  referrerSource?: string;
  adminFlag?: AdminFlag;
  adminNotes?: string;
  lastEventName?: string;
  lastEventAt?: string | null;
  eventCount?: number;
}

export interface ScopingMessageDTO {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  suggestedReplies: string[];
  createdAt: string;
}

export interface SavedStep4Progress {
  sessionId: string;
  slug: string;
  projectTitle: string;
  ownerName: string;
  notifMethod: NotifMethod;
  notifContact: string;
  notifDisplay: string;
  launchTimeline?: string;
  budgetRange?: string;
  step: CommitmentStep;
  maxVisitedStep?: CommitmentStep;
  timestamp: number;
}

export interface SavedPaidProject {
  id: string;
  slug: string;
  referenceCode: string;
  projectTitle: string;
  ownerName: string;
  projectType: ProjectType;
  paymentStatus: 'paid' | 'proof_uploaded';
  paymentCurrency: string;
  paymentAmount: number;
  amountNgn: number;
  budgetRange: string;
  launchTimeline: string;
  stage1Published: boolean;
  scopingTrack?: ScopingTrack;
  paidAt: string | null;
  updatedAt: string;
}
