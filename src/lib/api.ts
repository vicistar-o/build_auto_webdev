import type {
  AdminFlag,
  CommitmentStep,
  ExitView,
  FunnelDropoffStep,
  GuidedBriefDraft,
  NotifMethod,
  OwnershipMode,
  ProjectSessionDTO,
  ProjectType,
  PublicPlatformConfig,
  SavedPaidProject,
  SavedStep4Progress,
  ScopingMessageDTO,
  SessionForensicSummary,
  TelemetryEventDTO,
  WarmupAnswers,
} from '../types';
import { getCommitmentStepRank } from './flowHistoryLadder';
import {
  flushTelemetryQueue,
  getDeviceSummary,
  getReferrerSource,
  getVisitorId,
  recordTelemetryEvent,
} from './telemetry';

const STORAGE_CURRENT_SESSION_KEY = 'aliax_funnel_current_session_id';
const STORAGE_STEP4_PROGRESS_KEY = 'aliax_funnel_step4_progress';
const STORAGE_ACTIVE_MODAL_KEY = 'aliax_funnel_active_modal';
export const STORAGE_LOCAL_FUNNEL_STATE_KEY = 'aliax_funnel_local_state';
export const STORAGE_PAID_PROJECTS_KEY = 'aliax_funnel_paid_projects';
export const STORAGE_ADMIN_PASSCODE_KEY = 'aliax_admin_passcode';

export interface LocalFunnelSnapshot {
  session: ProjectSessionDTO;
  messages: ScopingMessageDTO[];
  stage: 'entry' | 'scoping' | 'building_preview' | 'preview_ready';
  modalOpen: boolean;
  currentStep: CommitmentStep;
  maxVisitedStep?: CommitmentStep | null;
  warmup?: WarmupAnswers | null;
  briefDraft?: GuidedBriefDraft | null;
  triggeredFeature: string;
  updatedAt: number;
}

export interface ActiveModalSessionSnapshot {
  sessionId: string;
  modalOpen: boolean;
  currentStep: CommitmentStep;
  exitView: ExitView;
  triggeredFeature: string;
  ownershipMode: OwnershipMode | null;
  projectTitle: string;
  ownerName: string;
  notifMethod: NotifMethod;
  notifContact: string;
  launchTimeline?: string;
  budgetRange?: string;
  maxVisitedStep: CommitmentStep;
}

export function saveCurrentSessionId(sessionId: string | null): void {
  try {
    if (!sessionId) {
      window.localStorage.removeItem(STORAGE_CURRENT_SESSION_KEY);
    } else {
      window.localStorage.setItem(STORAGE_CURRENT_SESSION_KEY, sessionId);
    }
  } catch {
    // Ignore storage quota / privacy blocks
  }
}

export function readCurrentSessionId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_CURRENT_SESSION_KEY);
  } catch {
    return null;
  }
}

export function saveStep4Progress(progress: SavedStep4Progress): void {
  try {
    window.localStorage.setItem(STORAGE_STEP4_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore
  }
}

export function readStep4Progress(): SavedStep4Progress | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_STEP4_PROGRESS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedStep4Progress;
    if (parsed && parsed.sessionId && getCommitmentStepRank(parsed.step) > 0) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearStep4Progress(): void {
  try {
    window.localStorage.removeItem(STORAGE_STEP4_PROGRESS_KEY);
  } catch {
    // Ignore
  }
}

export function readPaidProjects(): SavedPaidProject[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_PAID_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedPaidProject =>
        Boolean(item && typeof item === 'object' && typeof item.id === 'string' && item.id)
    );
  } catch {
    return [];
  }
}

export function savePaidProject(session: ProjectSessionDTO): SavedPaidProject[] {
  const entry: SavedPaidProject = {
    id: session.id,
    slug: session.slug,
    referenceCode: session.referenceCode,
    projectTitle: session.projectTitle,
    ownerName: session.ownerName,
    projectType: session.projectType,
    paymentStatus: session.paymentStatus === 'proof_uploaded' ? 'proof_uploaded' : 'paid',
    paymentCurrency: session.paymentCurrency,
    paymentAmount: session.paymentAmount,
    amountNgn: session.amountNgn,
    budgetRange: session.budgetRange,
    launchTimeline: session.launchTimeline,
    stage1Published: session.stage1Published,
    scopingTrack:
      session.extractedSpec?.scopingTrack ||
      (session.previewHtml?.includes('ALIAX_AUDIT_BRIEF') ? 'audit_nda' : 'new_build'),
    paidAt: session.paidAt,
    updatedAt: session.updatedAt,
  };
  const existing = readPaidProjects().filter((item) => item.id !== session.id);
  const next = [entry, ...existing].slice(0, 10);
  try {
    window.localStorage.setItem(STORAGE_PAID_PROJECTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function removePaidProject(sessionId: string): SavedPaidProject[] {
  const next = readPaidProjects().filter((item) => item.id !== sessionId);
  try {
    window.localStorage.setItem(STORAGE_PAID_PROJECTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function writeActiveModalSnapshot(snapshot: ActiveModalSessionSnapshot | null): void {
  try {
    if (!snapshot || !snapshot.modalOpen) {
      window.localStorage.removeItem(STORAGE_ACTIVE_MODAL_KEY);
    } else {
      window.localStorage.setItem(STORAGE_ACTIVE_MODAL_KEY, JSON.stringify(snapshot));
    }
  } catch {
    // Ignore
  }
}

export function readActiveModalSnapshot(): ActiveModalSessionSnapshot | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_ACTIVE_MODAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveModalSessionSnapshot;
    if (!parsed || typeof parsed !== 'object' || !parsed.sessionId) return null;
    if (parsed.currentStep === 'workspace_verifying') {
      parsed.currentStep = parsed.ownerName ? 'workspace_confirm' : 'workspace_entry';
    }
    return parsed;
  } catch {
    return null;
  }
}

export function readLocalFunnelState(): LocalFunnelSnapshot | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_LOCAL_FUNNEL_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalFunnelSnapshot;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.session ||
      typeof parsed.session.id !== 'string' ||
      !parsed.session.id
    ) {
      return null;
    }
    if (parsed.currentStep === 'workspace_verifying') {
      parsed.currentStep = parsed.session.ownerName ? 'workspace_confirm' : 'workspace_entry';
    }
    if (parsed.maxVisitedStep === 'workspace_verifying') {
      parsed.maxVisitedStep = 'workspace_confirm';
    }
    if (!Array.isArray(parsed.messages)) {
      parsed.messages = [];
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeLocalFunnelState(snapshot: LocalFunnelSnapshot | null): void {
  try {
    if (!snapshot) {
      window.localStorage.removeItem(STORAGE_LOCAL_FUNNEL_STATE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_LOCAL_FUNNEL_STATE_KEY, JSON.stringify(snapshot));
    }
  } catch {
    // Ignore storage quota / privacy blocks
  }
}

export function clearLocalFunnelState(): void {
  writeLocalFunnelState(null);
}

export function readSavedAdminPasscode(): string {
  try {
    if (typeof window === 'undefined') return '';
    const saved = window.localStorage.getItem(STORAGE_ADMIN_PASSCODE_KEY);
    return saved ? saved.trim() : '';
  } catch {
    return '';
  }
}

export function saveAdminPasscode(passcode: string): void {
  const trimmed = passcode.trim();
  if (!trimmed) {
    clearSavedAdminPasscode();
    return;
  }
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_ADMIN_PASSCODE_KEY, trimmed);
  } catch {
    // Ignore storage quota / privacy blocks
  }
}

export function clearSavedAdminPasscode(): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(STORAGE_ADMIN_PASSCODE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy blocks
  }
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(STORAGE_ADMIN_PASSCODE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy blocks
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function isSessionNotFoundError(err: unknown): boolean {
  if (err instanceof ApiError && err.status === 404) return true;
  const msg = err instanceof Error ? err.message : '';
  return /\b(?:project\s+)?session\s+not\s+found\b/i.test(msg);
}

export function isAdminAuthError(err: unknown): boolean {
  if (err instanceof ApiError && (err.status === 401 || err.status === 403)) return true;
  const msg = err instanceof Error ? err.message : '';
  return /\b(?:invalid\s+admin\s+passcode|unauthorized)\b/i.test(msg);
}

async function apiFetch<T>(url: string, init?: Parameters<typeof fetch>[1]): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status);
  }
  return data;
}

export async function fetchPublicConfig(): Promise<{ config: PublicPlatformConfig }> {
  return apiFetch('/api/config');
}

export async function createScopingSession(
  projectType: ProjectType,
  sectorHint?: string
): Promise<{
  session: ProjectSessionDTO;
  messages: ScopingMessageDTO[];
  config: PublicPlatformConfig;
}> {
  return apiFetch('/api/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      projectType,
      sectorHint,
      visitorId: getVisitorId(),
      deviceSummary: getDeviceSummary(),
      referrerSource: getReferrerSource(),
    }),
  });
}

export async function fetchSession(idOrSlug: string): Promise<{
  session: ProjectSessionDTO;
  messages: ScopingMessageDTO[];
  config: PublicPlatformConfig;
}> {
  return apiFetch(`/api/sessions/${encodeURIComponent(idOrSlug)}`);
}

export async function sendScopingMessage(
  sessionId: string,
  content: string,
  warmupContext?: string
): Promise<{
  session: ProjectSessionDTO;
  messages: ScopingMessageDTO[];
  usedFallback?: boolean;
}> {
  const endpoint = `/api/sessions/${encodeURIComponent(sessionId)}/messages`;
  const cleanCtx = (warmupContext || '').trim().slice(0, 240);
  const init = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cleanCtx ? { content, warmupContext: cleanCtx } : { content }),
  };

  try {
    return await apiFetch(endpoint, init);
  } catch (err) {
    // Retry once silently on transient network drop (e.g. mobile tower switch / Failed to fetch)
    const msg = err instanceof Error ? err.message : '';
    const isNetworkError =
      err instanceof TypeError || /failed to fetch|networkerror|load failed|aborted/i.test(msg);
    if (!isNetworkError) throw err;
    await new Promise((resolve) => window.setTimeout(resolve, 900));
    return apiFetch(endpoint, init);
  }
}

export async function submitStructuredBrief(
  sessionId: string,
  payload: {
    intent: string;
    ideaText: string;
    paymentOrGoal: string;
    brandName?: string;
    pickNameForMe?: boolean;
    scopingTrack: 'standard' | 'audit_nda';
  }
): Promise<{
  session: ProjectSessionDTO;
  messages: ScopingMessageDTO[];
}> {
  const endpoint = `/api/sessions/${encodeURIComponent(sessionId)}/submit-brief`;
  const init = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  };

  try {
    return await apiFetch(endpoint, init);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const isNetworkError =
      err instanceof TypeError || /failed to fetch|networkerror|load failed|aborted/i.test(msg);
    if (!isNetworkError) throw err;
    await new Promise((resolve) => window.setTimeout(resolve, 900));
    return apiFetch(endpoint, init);
  }
}

export async function generateFrontPreviewRequest(
  sessionId: string,
  forceRegenerate = false
): Promise<{
  session: ProjectSessionDTO;
  reusedExisting?: boolean;
  rateLimited?: boolean;
  usedFallback?: boolean;
}> {
  return apiFetch(`/api/sessions/${encodeURIComponent(sessionId)}/generate-preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ forceRegenerate }),
  });
}

export async function patchFunnelState(
  sessionId: string,
  payload: Partial<{
    triggeredFeature: string;
    ownershipMode: OwnershipMode | null;
    projectTitle: string;
    ownerName: string;
    notifMethod: NotifMethod;
    notifContact: string;
    notifDisplay: string;
    contactCaptured: boolean;
    funnelStep: string;
    maxVisitedStep: string;
    launchTimeline: string;
    budgetRange: string;
    audioQualified: boolean;
  }>
): Promise<{ session: ProjectSessionDTO }> {
  return apiFetch(`/api/sessions/${encodeURIComponent(sessionId)}/funnel`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function submitExitInquiry(payload: {
  sessionId?: string | null;
  fromStep: string;
  whatsappContact: string;
  question: string;
}): Promise<{ inquiryId: string; priceSeen: number; status: string }> {
  return apiFetch('/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function logFunnelTelemetry(
  sessionId: string | null,
  actionName: string,
  category = 'funnel',
  step = '',
  meta: Record<string, unknown> = {}
): void {
  recordTelemetryEvent(sessionId, actionName, category, step, meta);
}

export async function flushTelemetry(sessionId: string | null): Promise<void> {
  await flushTelemetryQueue(sessionId, false);
}

export async function initPaymentTransaction(
  sessionId: string,
  channel = 'bank_transfer',
  forceNgn = false
): Promise<{
  reference: string;
  amount: number;
  amountNgn: number;
  currency: string;
  fallbackNgnAmount: number;
  customerName: string;
  customerEmail: string;
  korapayPublicKey: string;
  hasLiveKorapayKey: boolean;
  narration: string;
  notificationUrl?: string;
  metadata?: Record<string, string>;
}> {
  return apiFetch('/api/payments/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, channel, forceNgn }),
  });
}

export async function verifyPaymentTransaction(payload: {
  sessionId: string;
  reference: string;
  sandboxDemo?: boolean;
}): Promise<{
  verified: boolean;
  status?: string;
  message?: string;
  session?: ProjectSessionDTO;
}> {
  return apiFetch('/api/payments/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function uploadPaymentProofFile(
  sessionId: string,
  file: File
): Promise<{ uploaded: boolean; session: ProjectSessionDTO }> {
  const form = new FormData();
  form.append('sessionId', sessionId);
  form.append('proof', file);
  return apiFetch('/api/payments/upload-proof', {
    method: 'POST',
    body: form,
  });
}

export async function fetchStage1Prototype(
  slug: string,
  passcode?: string
): Promise<{
  session: {
    id: string;
    referenceCode: string;
    slug: string;
    projectTitle: string;
    ownerName: string;
    stage1Html: string;
    stage1Published: boolean;
  };
  config: PublicPlatformConfig;
}> {
  return apiFetch(`/api/stage1/${encodeURIComponent(slug)}`, {
    headers: passcode ? { 'x-admin-passcode': passcode } : undefined,
  });
}

export async function fetchAdminOverview(passcode: string) {
  return apiFetch<{
    metrics: {
      totalSessions: number;
      previewsGenerated: number;
      contactsCaptured: number;
      proofsUploaded: number;
      paidCount: number;
      exitInquiriesCount: number;
      revenueNgn: number;
    };
    sessions: ProjectSessionDTO[];
    inquiries: Array<{
      id: string;
      session_id: string | null;
      from_step: string;
      whatsapp_contact: string;
      question: string;
      price_seen: number;
      anchor_price_seen: number;
      status: string;
      created_at: string;
    }>;
    telemetryCounts: Array<{ action_name: string; total: number }>;
    funnelDropoff: FunnelDropoffStep[];
    config: Record<string, string | number>;
    hasOpenRouterKey: boolean;
    hasKorapaySecretKey: boolean;
  }>('/api/admin/overview', {
    headers: { 'x-admin-passcode': passcode },
  });
}

export async function fetchAdminSessionDetail(passcode: string, sessionId: string) {
  return apiFetch<{
    session: ProjectSessionDTO & { stage1PrototypeHtml?: string };
    messages: ScopingMessageDTO[];
    transactions: Array<{
      id: number;
      reference: string;
      amount_ngn: number;
      currency?: string;
      status: string;
      channel: string;
      created_at: string;
      verified_at: string | null;
    }>;
    events: TelemetryEventDTO[];
    forensicSummary: SessionForensicSummary;
  }>(`/api/admin/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { 'x-admin-passcode': passcode },
  });
}

export async function updateAdminSessionManage(
  passcode: string,
  sessionId: string,
  payload: { adminFlag?: AdminFlag; adminNotes?: string }
): Promise<{ session: ProjectSessionDTO }> {
  return apiFetch(`/api/admin/sessions/${encodeURIComponent(sessionId)}/manage`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-passcode': passcode,
    },
    body: JSON.stringify(payload),
  });
}

export async function updateAdminConfig(
  passcode: string,
  payload: Record<string, string | number | boolean>
) {
  return apiFetch('/api/admin/config', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-passcode': passcode,
    },
    body: JSON.stringify(payload),
  });
}

export async function uploadAdminAudio(passcode: string, file: File): Promise<{ audioUrl: string }> {
  const form = new FormData();
  form.append('audio', file);
  return apiFetch('/api/admin/upload-audio', {
    method: 'POST',
    headers: { 'x-admin-passcode': passcode },
    body: form,
  });
}

export async function approveAdminPayment(passcode: string, sessionId: string) {
  return apiFetch(`/api/admin/sessions/${encodeURIComponent(sessionId)}/approve-payment`, {
    method: 'PATCH',
    headers: { 'x-admin-passcode': passcode },
  });
}

export async function generateAdminStage1(
  passcode: string,
  sessionId: string,
  engineerNotes: string
): Promise<{
  session: ProjectSessionDTO;
  stage1PrototypeHtml: string;
  usedFallback: boolean;
}> {
  return apiFetch(`/api/admin/sessions/${encodeURIComponent(sessionId)}/generate-stage1`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-passcode': passcode,
    },
    body: JSON.stringify({ engineerNotes }),
  });
}

export async function updateAdminStage1Publish(
  passcode: string,
  sessionId: string,
  stage1Published: boolean
): Promise<{ session: ProjectSessionDTO }> {
  return apiFetch(`/api/admin/sessions/${encodeURIComponent(sessionId)}/stage1`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-passcode': passcode,
    },
    body: JSON.stringify({ stage1Published }),
  });
}

export async function deleteAdminSession(
  passcode: string,
  sessionId: string
): Promise<{
  ok: boolean;
  deletedSessionId: string;
  deletedReferenceCode: string;
  deletedCounts: {
    messages: number;
    telemetry: number;
    payments: number;
    exits: number;
    sessions: number;
    proofDeleted: boolean;
  };
}> {
  return apiFetch(`/api/admin/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
    headers: { 'x-admin-passcode': passcode },
  });
}

export async function clearAllAdminData(passcode: string): Promise<{
  ok: boolean;
  deletedCounts: {
    telemetry: number;
    exits: number;
    payments: number;
    messages: number;
    sessions: number;
    r2Proofs: number;
  };
}> {
  return apiFetch('/api/admin/data', {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-passcode': passcode,
    },
    body: JSON.stringify({ confirm: 'DELETE_ALL_USER_DATA' }),
  });
}
