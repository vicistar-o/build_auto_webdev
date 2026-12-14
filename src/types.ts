export type ProjectType = 'mobile_app' | 'website' | 'both';
export type OwnershipMode = 'managed_business_ownership' | 'direct_code_handover';
export type NotifMethod = 'whatsapp' | 'sms' | 'email';
export type PaymentStatus = 'unpaid' | 'pending_transfer' | 'proof_uploaded' | 'paid';

export type CommitmentStep =
  | 'ownership_setup'
  | 'workspace_entry'
  | 'workspace_verifying'
  | 'workspace_confirm'
  | 'notif_select'
  | 'notif_input'
  | 'notif_confirm'
  | 'final_commitment';

export type ExitView = 'none' | 'exit_prompt' | 'need_help' | 'inquiry_sent';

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
  audioQualified: boolean;
  paymentStatus: PaymentStatus;
  paymentChannel: string;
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
  step: 'final_commitment';
  timestamp: number;
}
