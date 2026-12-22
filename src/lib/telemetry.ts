import { useEffect, useRef, type RefObject } from 'react';

const VISITOR_ID_KEY = 'aliax_visitor_id';
const TELEMETRY_SEQ_KEY = 'aliax_telemetry_seq';
const FIRST_SOURCE_KEY = 'aliax_first_source';
const TELEMETRY_QUEUE_KEY = 'aliax_telemetry_queue';
const CURRENT_SESSION_KEY = 'aliax_funnel_current_session_id';

const MAX_QUEUE_SIZE = 80;
const MAX_BATCH_SIZE = 60;
const FLUSH_DEBOUNCE_MS = 900;

const CRITICAL_EVENTS = new Set([
  'viewed_landing',
  'selected_warmup_for',
  'selected_warmup_stage',
  'selected_warmup_goal',
  'viewed_scoping_typing_box',
  'toggled_nda_first',
  'viewed_audit_brief',
  'closed_korapay_via_back',
  'korapay_sdk_error',
  'pressed_hardware_back',
  'pressed_hardware_back_in_modal',
  'clicked_final_pay_cta',
  'korapay_payment_verified',
  'tab_hidden',
  'page_exit',
  'submitted_contact_line',
  'selected_budget_range',
]);

export interface QueuedTelemetryEvent {
  eventId: string;
  sessionId: string | null;
  visitorId: string;
  clientSeq: number;
  clientTs: number;
  actionName: string;
  category: string;
  step: string;
  meta: Record<string, unknown>;
}

let memoryVisitorId: string | null = null;
let memorySeq = 0;
let memoryQueue: QueuedTelemetryEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let lastKnownSessionId: string | null = null;
let lifecycleInitialized = false;
let isFlushing = false;
let flushPending = false;
let activeFlushPromise: Promise<void> | null = null;
let storageWriteFailed = false;

function sanitizeSessionId(id?: string | null): string | null {
  const t = (id || '').trim();
  return t && !t.startsWith('pending_') ? t : null;
}

function safeStorageGet(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    // Ignore storage quota or private mode blocks
    return false;
  }
}

function generateUuid(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // Fallback below
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getVisitorId(): string {
  if (memoryVisitorId) return memoryVisitorId;
  const stored = safeStorageGet(VISITOR_ID_KEY);
  if (stored && stored.trim()) {
    memoryVisitorId = stored.trim();
    return memoryVisitorId;
  }
  const fresh = generateUuid();
  memoryVisitorId = fresh;
  safeStorageSet(VISITOR_ID_KEY, fresh);
  return fresh;
}

export function nextClientSeq(): number {
  const storedRaw = safeStorageGet(TELEMETRY_SEQ_KEY);
  const storedNum = storedRaw ? Number.parseInt(storedRaw, 10) : 0;
  const base = Number.isFinite(storedNum) && storedNum > 0 ? storedNum : 0;
  const next = Math.max(memorySeq, base) + 1;
  memorySeq = next;
  safeStorageSet(TELEMETRY_SEQ_KEY, String(next));
  return next;
}

export function getDeviceSummary(): string {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return 'Unknown · Browser · 0x0';
  }
  const ua = navigator.userAgent || '';
  let os = 'Desktop';
  if (/Android/i.test(ua)) {
    os = 'Android';
  } else if (/iPhone|iPad|iPod/i.test(ua)) {
    os = 'iOS';
  }

  let browser = 'Browser';
  if (/FBAN|FBAV|FB_IAB|FBIOS|FBDV|FBMD|Instagram|Messenger|Barcelona/i.test(ua)) {
    browser = 'Meta IAB';
  } else if (/WhatsApp/i.test(ua)) {
    browser = 'WhatsApp IAB';
  } else if (/EdgA|EdgiOS|Edg\//i.test(ua)) {
    browser = 'Edge';
  } else if (/SamsungBrowser/i.test(ua)) {
    browser = 'Samsung';
  } else if (/OPR\/|Opera/i.test(ua)) {
    browser = 'Opera';
  } else if (/FxiOS|Firefox/i.test(ua)) {
    browser = 'Firefox';
  } else if (/CriOS|Chrome/i.test(ua)) {
    browser = 'Chrome';
  } else if (/Safari/i.test(ua)) {
    browser = 'Safari';
  }

  const width = Math.round(window.innerWidth || window.screen?.width || 0);
  const height = Math.round(window.innerHeight || window.screen?.height || 0);
  return `${os} · ${browser} · ${width}x${height}`;
}

export function getReferrerSource(): string {
  const existing = safeStorageGet(FIRST_SOURCE_KEY);
  if (existing && existing.trim()) {
    return existing.trim();
  }

  let source = 'direct';
  try {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search || '');
      if (params.has('fbclid')) {
        source = 'meta_ad (fbclid)';
      } else {
        const utmSource = params.get('utm_source')?.trim();
        const utmCampaign = params.get('utm_campaign')?.trim();
        if (utmSource) {
          source = utmCampaign ? `${utmSource}/${utmCampaign}` : utmSource;
        } else if (typeof document !== 'undefined' && document.referrer) {
          const refUrl = new URL(document.referrer);
          const refHost = refUrl.hostname.replace(/^www\./, '');
          const curHost = window.location.hostname.replace(/^www\./, '');
          if (refHost && refHost !== curHost) {
            source = refHost;
          }
        }
      }
    }
  } catch {
    source = 'direct';
  }

  safeStorageSet(FIRST_SOURCE_KEY, source);
  return source;
}

function isValidQueuedEvent(item: unknown): item is QueuedTelemetryEvent {
  return (
    typeof item === 'object' &&
    item !== null &&
    !Array.isArray(item) &&
    typeof (item as QueuedTelemetryEvent).actionName === 'string' &&
    (item as QueuedTelemetryEvent).actionName.length > 0
  );
}

function readQueue(): QueuedTelemetryEvent[] {
  if (storageWriteFailed) {
    return [...memoryQueue];
  }
  const raw = safeStorageGet(TELEMETRY_QUEUE_KEY);
  if (!raw) return [...memoryQueue];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(isValidQueuedEvent);
      memoryQueue = valid;
      return [...valid];
    }
  } catch {
    // Ignore corrupt queue
  }
  return [...memoryQueue];
}

function writeQueue(queue: QueuedTelemetryEvent[]): void {
  const trimmed = queue.length > MAX_QUEUE_SIZE ? queue.slice(queue.length - MAX_QUEUE_SIZE) : queue;
  memoryQueue = trimmed;
  const ok = safeStorageSet(TELEMETRY_QUEUE_KEY, JSON.stringify(trimmed));
  storageWriteFailed = !ok;
}

function restoreBatchToFront(batch: QueuedTelemetryEvent[]): void {
  if (batch.length === 0) return;
  const current = readQueue();
  const seen = new Set(current.map((item) => item.eventId));
  const restored = batch.filter((item) => !seen.has(item.eventId));
  writeQueue([...restored, ...current]);
}

export function setTelemetrySessionId(sessionId: string | null): void {
  const clean = sanitizeSessionId(sessionId);
  if (clean) {
    lastKnownSessionId = clean;
  } else if (sessionId === null) {
    lastKnownSessionId = null;
  }
}

export function recordTelemetryEvent(
  sessionId: string | null,
  actionName: string,
  category = 'funnel',
  step = '',
  meta: Record<string, unknown> = {}
): void {
  if (!actionName) return;
  const explicitSessionId = sanitizeSessionId(sessionId);
  const effectiveSessionId =
    explicitSessionId ||
    sanitizeSessionId(lastKnownSessionId) ||
    sanitizeSessionId(safeStorageGet(CURRENT_SESSION_KEY)) ||
    null;

  if (explicitSessionId) {
    lastKnownSessionId = explicitSessionId;
  }

  const event: QueuedTelemetryEvent = {
    eventId: generateUuid(),
    sessionId: effectiveSessionId,
    visitorId: getVisitorId(),
    clientSeq: nextClientSeq(),
    clientTs: Date.now(),
    actionName,
    category,
    step,
    meta: meta || {},
  };

  const queue = readQueue();
  queue.push(event);
  writeQueue(queue);

  if (CRITICAL_EVENTS.has(actionName)) {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    const useBeacon = actionName === 'tab_hidden' || actionName === 'page_exit';
    void flushTelemetryQueue(effectiveSessionId, useBeacon);
    return;
  }

  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushTelemetryQueue(lastKnownSessionId, false);
  }, FLUSH_DEBOUNCE_MS);
}

function groupBatchBySession(
  batch: QueuedTelemetryEvent[],
  fallbackSessionId: string | null
): Array<{ sessionId: string | null; events: QueuedTelemetryEvent[] }> {
  const groups = new Map<string, { sessionId: string | null; events: QueuedTelemetryEvent[] }>();
  for (const evt of batch) {
    const evtSessionId =
      evt.sessionId === null ? fallbackSessionId : sanitizeSessionId(evt.sessionId);
    const key = evtSessionId ?? '__null__';
    let group = groups.get(key);
    if (!group) {
      group = { sessionId: evtSessionId, events: [] };
      groups.set(key, group);
    }
    group.events.push(evt);
  }
  return Array.from(groups.values());
}

function buildTelemetryPayload(sessionId: string | null, events: QueuedTelemetryEvent[]) {
  return {
    sessionId,
    visitorId: getVisitorId(),
    deviceSummary: getDeviceSummary(),
    referrerSource: getReferrerSource(),
    events: events.map((evt) => ({
      eventId: evt.eventId,
      clientSeq: evt.clientSeq,
      clientTs: evt.clientTs,
      actionName: evt.actionName,
      category: evt.category,
      step: evt.step,
      meta: evt.meta,
    })),
  };
}

async function flushSingleBatch(sessionId?: string | null): Promise<boolean> {
  const queue = readQueue();
  if (queue.length === 0) return true;

  const batch = queue.slice(0, MAX_BATCH_SIZE);
  const remaining = queue.slice(batch.length);
  writeQueue(remaining);

  const fallbackSessionId =
    sanitizeSessionId(sessionId) ||
    sanitizeSessionId(lastKnownSessionId) ||
    sanitizeSessionId(safeStorageGet(CURRENT_SESSION_KEY)) ||
    null;

  const groups = groupBatchBySession(batch, fallbackSessionId);
  const failedEvents: QueuedTelemetryEvent[] = [];

  for (const group of groups) {
    const payload = buildTelemetryPayload(group.sessionId, group.events);
    try {
      const res = await fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      });
      if (!res.ok) {
        throw new Error('HTTP ' + res.status);
      }
    } catch {
      failedEvents.push(...group.events);
    }
  }

  if (failedEvents.length > 0) {
    restoreBatchToFront(failedEvents);
    return false;
  }
  return true;
}

export async function flushTelemetryQueue(
  sessionId?: string | null,
  useBeacon = false
): Promise<void> {
  if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    const queue = readQueue();
    if (queue.length === 0) return;

    const batch = queue.slice(0, MAX_BATCH_SIZE);
    const remaining = queue.slice(batch.length);
    writeQueue(remaining);

    const fallbackSessionId =
      sanitizeSessionId(sessionId) ||
      sanitizeSessionId(lastKnownSessionId) ||
      sanitizeSessionId(safeStorageGet(CURRENT_SESSION_KEY)) ||
      null;

    const groups = groupBatchBySession(batch, fallbackSessionId);
    const failedEvents: QueuedTelemetryEvent[] = [];

    for (const group of groups) {
      const payload = buildTelemetryPayload(group.sessionId, group.events);
      try {
        const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
        const queued = navigator.sendBeacon('/api/telemetry', blob);
        if (!queued) {
          failedEvents.push(...group.events);
        }
      } catch {
        failedEvents.push(...group.events);
      }
    }

    if (failedEvents.length > 0) {
      restoreBatchToFront(failedEvents);
    }
    return;
  }

  if (isFlushing) {
    flushPending = true;
    return activeFlushPromise ?? Promise.resolve();
  }

  const runDrain = async (): Promise<void> => {
    isFlushing = true;
    let nextSessionId = sessionId;
    try {
      do {
        flushPending = false;
        const hadSuccess = await flushSingleBatch(nextSessionId);
        nextSessionId = undefined;
        if (!hadSuccess) {
          break;
        }
      } while (flushPending || readQueue().length > 0);
    } finally {
      isFlushing = false;
      flushPending = false;
      activeFlushPromise = null;
    }
  };

  activeFlushPromise = runDrain();
  return activeFlushPromise;
}

export function initGlobalTelemetryLifecycle(): void {
  if (lifecycleInitialized || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  lifecycleInitialized = true;

  const resolveActiveSessionId = () =>
    sanitizeSessionId(lastKnownSessionId) ||
    sanitizeSessionId(safeStorageGet(CURRENT_SESSION_KEY)) ||
    null;

  document.addEventListener('visibilitychange', () => {
    const sid = resolveActiveSessionId();
    if (document.visibilityState === 'hidden') {
      recordTelemetryEvent(sid, 'tab_hidden', 'lifecycle', '', {});
    } else if (document.visibilityState === 'visible') {
      recordTelemetryEvent(sid, 'tab_visible', 'lifecycle', '', {});
    }
  });

  window.addEventListener('pagehide', () => {
    const sid = resolveActiveSessionId();
    recordTelemetryEvent(sid, 'page_exit', 'lifecycle', '', {});
  });
}

export function useScrollDepthTracker(
  sessionId: string | null,
  stepName: string,
  containerRef?: RefObject<HTMLElement | null>
): void {
  const firedRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    firedRef.current = new Set();
  }, [sessionId, stepName]);

  useEffect(() => {
    if (typeof window === 'undefined' || !stepName) return;

    const milestones = [25, 50, 75, 100];
    let rafId: number | null = null;
    let initialScrollTop: number | null = null;
    let initialPct: number | null = null;

    const getScrollMetrics = () => {
      const el = containerRef?.current;
      if (el) {
        return {
          scrollTop: el.scrollTop,
          clientHeight: el.clientHeight,
          scrollHeight: el.scrollHeight,
        };
      }
      const doc = document.documentElement;
      return {
        scrollTop: window.scrollY || doc.scrollTop || 0,
        clientHeight: window.innerHeight || doc.clientHeight || 0,
        scrollHeight: doc.scrollHeight || document.body?.scrollHeight || 0,
      };
    };

    const captureBaseline = () => {
      const { scrollTop, clientHeight, scrollHeight } = getScrollMetrics();
      if (scrollHeight <= 0 || clientHeight <= 0) return;
      initialScrollTop = scrollTop;
      initialPct = Math.min(100, Math.round(((scrollTop + clientHeight) / scrollHeight) * 100));
    };

    captureBaseline();

    const measureAndEmit = () => {
      rafId = null;
      const { scrollTop, clientHeight, scrollHeight } = getScrollMetrics();
      if (scrollHeight <= 0 || clientHeight <= 0) return;
      const pct = Math.min(100, Math.round(((scrollTop + clientHeight) / scrollHeight) * 100));

      if (initialScrollTop === null || initialPct === null) {
        initialScrollTop = scrollTop;
        initialPct = pct;
        return;
      }

      // Ignore page-load / browser scroll-restore bursts; only track genuine user scrolling
      if (Math.abs(scrollTop - initialScrollTop) < 24) return;

      for (const m of milestones) {
        if (m > initialPct && pct >= m && !firedRef.current.has(m)) {
          firedRef.current.add(m);
          recordTelemetryEvent(sessionId, 'scroll_depth', 'engagement', stepName, {
            depthPct: m,
          });
        }
      }
    };

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(measureAndEmit);
    };

    const target: EventTarget = containerRef?.current ?? window;
    target.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      target.removeEventListener('scroll', onScroll);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [sessionId, stepName, containerRef]);
}
