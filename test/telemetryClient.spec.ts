import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface MockStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  clear: () => void;
  store: Map<string, string>;
}

function createMockStorage(options?: { throwOnSetKeys?: Set<string> }): MockStorage {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      if (options?.throwOnSetKeys?.has(key)) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

function setupBrowserGlobals(options?: {
  throwOnSetKeys?: Set<string>;
  sendBeaconImpl?: (url: string, data?: unknown) => boolean;
  fetchImpl?: typeof fetch;
}) {
  const localStorage = createMockStorage({ throwOnSetKeys: options?.throwOnSetKeys });
  const windowListeners = new Map<string, Array<() => void>>();
  const docListeners = new Map<string, Array<() => void>>();

  const mockWindow = {
    localStorage,
    location: { search: '', hostname: 'aliax.example' },
    innerWidth: 1280,
    innerHeight: 800,
    screen: { width: 1280, height: 800 },
    addEventListener(type: string, cb: () => void) {
      const list = windowListeners.get(type) ?? [];
      list.push(cb);
      windowListeners.set(type, list);
    },
    removeEventListener(type: string, cb: () => void) {
      const list = windowListeners.get(type) ?? [];
      windowListeners.set(
        type,
        list.filter((fn) => fn !== cb)
      );
    },
  };

  const mockDocument = {
    visibilityState: 'visible' as 'visible' | 'hidden',
    referrer: '',
    addEventListener(type: string, cb: () => void) {
      const list = docListeners.get(type) ?? [];
      list.push(cb);
      docListeners.set(type, list);
    },
    removeEventListener(type: string, cb: () => void) {
      const list = docListeners.get(type) ?? [];
      docListeners.set(
        type,
        list.filter((fn) => fn !== cb)
      );
    },
  };

  const sendBeacon = vi.fn(options?.sendBeaconImpl ?? (() => true));
  const mockNavigator = {
    userAgent: 'Mozilla/5.0 Chrome/120.0',
    sendBeacon,
  };

  const fetchMock = vi.fn(
    options?.fetchImpl ??
      (async () => new Response(JSON.stringify({ ok: true }), { status: 200 }))
  );

  vi.stubGlobal('window', mockWindow);
  vi.stubGlobal('document', mockDocument);
  vi.stubGlobal('navigator', mockNavigator);
  vi.stubGlobal('fetch', fetchMock);

  return {
    localStorage,
    mockDocument,
    sendBeacon,
    fetchMock,
    dispatchWindow(type: string) {
      for (const cb of windowListeners.get(type) ?? []) cb();
    },
    dispatchDocument(type: string) {
      for (const cb of docListeners.get(type) ?? []) cb();
    },
  };
}

describe('Client telemetry resilience & session isolation', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sanitizes pending_* sessionIds in setTelemetrySessionId, recordTelemetryEvent, and flushTelemetryQueue', async () => {
    const env = setupBrowserGlobals();
    const telemetry = await import('../src/lib/telemetry');

    telemetry.setTelemetrySessionId('pending_1700000000');
    telemetry.recordTelemetryEvent('pending_1700000000', 'viewed_scoping_chat', 'navigation', 'scoping');

    await telemetry.flushTelemetryQueue('pending_1700000000', false);

    expect(env.fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(env.fetchMock.mock.calls[0][1]?.body));
    expect(body.sessionId).toBeNull();
    expect(body.events).toHaveLength(1);
    expect(body.events[0].actionName).toBe('viewed_scoping_chat');
  });

  it('groups mixed-session batches by each event sessionId without stamping Session A events with Session B', async () => {
    const env = setupBrowserGlobals();
    const telemetry = await import('../src/lib/telemetry');

    telemetry.recordTelemetryEvent('session-A', 'clicked_start_fresh_project', 'funnel', 'entry');
    telemetry.setTelemetrySessionId('session-B');
    telemetry.recordTelemetryEvent('session-B', 'selected_project_preset', 'entry', 'entry');
    telemetry.recordTelemetryEvent(null, 'null_session_event', 'funnel', 'entry');

    await telemetry.flushTelemetryQueue('session-B', false);

    expect(env.fetchMock).toHaveBeenCalledTimes(2);
    const payloads = env.fetchMock.mock.calls.map((call) =>
      JSON.parse(String(call[1]?.body))
    );

    const groupA = payloads.find((p) => p.sessionId === 'session-A');
    const groupB = payloads.find((p) => p.sessionId === 'session-B');

    expect(groupA).toBeDefined();
    expect(groupA.events.map((e: { actionName: string }) => e.actionName)).toEqual([
      'clicked_start_fresh_project',
    ]);

    expect(groupB).toBeDefined();
    expect(groupB.events.map((e: { actionName: string }) => e.actionName)).toEqual([
      'selected_project_preset',
      'null_session_event',
    ]);
  });

  it('chains a follow-up drain when a critical event is queued while isFlushing is true, and re-queues on HTTP 500', async () => {
    let resolveFirstFetch!: (res: Response) => void;
    let callCount = 0;

    const env = setupBrowserGlobals({
      fetchImpl: async () => {
        callCount += 1;
        if (callCount === 1) {
          return await new Promise<Response>((resolve) => {
            resolveFirstFetch = resolve;
          });
        }
        if (callCount === 2) {
          return new Response('Server Error', { status: 500 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });

    const telemetry = await import('../src/lib/telemetry');

    telemetry.recordTelemetryEvent('sess-1', 'non_critical_step', 'funnel', 'step1');
    const firstFlush = telemetry.flushTelemetryQueue('sess-1', false);

    // First fetch is now in-flight (isFlushing === true)
    expect(env.fetchMock).toHaveBeenCalledTimes(1);

    // Queue a critical event while first flush is still in-flight
    telemetry.recordTelemetryEvent('sess-1', 'clicked_final_pay_cta', 'conversion', 'final');

    // Resolve first flush with 200 OK -> chained drain should immediately send critical event (call 2 -> HTTP 500)
    resolveFirstFetch(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    await firstFlush;

    expect(env.fetchMock).toHaveBeenCalledTimes(2);
    const secondPayload = JSON.parse(String(env.fetchMock.mock.calls[1][1]?.body));
    expect(secondPayload.events.map((e: { actionName: string }) => e.actionName)).toEqual([
      'clicked_final_pay_cta',
    ]);

    // Because call 2 returned HTTP 500, clicked_final_pay_cta must have been re-queued and succeed on call 3
    await telemetry.flushTelemetryQueue('sess-1', false);
    expect(env.fetchMock).toHaveBeenCalledTimes(3);
    const thirdPayload = JSON.parse(String(env.fetchMock.mock.calls[2][1]?.body));
    expect(thirdPayload.events.map((e: { actionName: string }) => e.actionName)).toEqual([
      'clicked_final_pay_cta',
    ]);
  });

  it('survives QuotaExceededError without infinite re-send loop and ignores [null] queue entries', async () => {
    const env = setupBrowserGlobals({
      throwOnSetKeys: new Set(['aliax_telemetry_queue']),
    });

    // Seed localStorage with [null] + one stale event before QuotaExceededError hits on writeQueue
    env.localStorage.store.set(
      'aliax_telemetry_queue',
      JSON.stringify([
        null,
        {
          eventId: 'evt-stale-1',
          sessionId: 'sess-q',
          visitorId: 'vis-1',
          clientSeq: 1,
          clientTs: 1700000000000,
          actionName: 'seeded_event',
          category: 'funnel',
          step: 'entry',
          meta: {},
        },
      ])
    );

    const telemetry = await import('../src/lib/telemetry');

    // First flush reads seeded_event (filtering out null), sends it, and fails to clear localStorage due to QuotaExceededError
    await telemetry.flushTelemetryQueue('sess-q', false);
    expect(env.fetchMock).toHaveBeenCalledTimes(1);
    const firstPayload = JSON.parse(String(env.fetchMock.mock.calls[0][1]?.body));
    expect(firstPayload.events).toHaveLength(1);
    expect(firstPayload.events[0].actionName).toBe('seeded_event');

    // Subsequent flush must use memoryQueue (now empty) instead of re-reading stale localStorage forever
    await telemetry.flushTelemetryQueue('sess-q', false);
    expect(env.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fires sendBeacon only once per visibilitychange hidden or pagehide even when sendBeacon returns false', async () => {
    const env = setupBrowserGlobals({
      sendBeaconImpl: () => false,
    });

    const telemetry = await import('../src/lib/telemetry');
    telemetry.setTelemetrySessionId('sess-exit');
    telemetry.initGlobalTelemetryLifecycle();

    env.mockDocument.visibilityState = 'hidden';
    env.dispatchDocument('visibilitychange');
    expect(env.sendBeacon).toHaveBeenCalledTimes(1);

    env.dispatchWindow('pagehide');
    expect(env.sendBeacon).toHaveBeenCalledTimes(2);
  });

  it('flushes viewed_landing immediately without waiting for the debounce timer', async () => {
    const env = setupBrowserGlobals();
    const telemetry = await import('../src/lib/telemetry');

    telemetry.recordTelemetryEvent(null, 'viewed_landing', 'navigation', 'entry', {
      deviceSummary: telemetry.getDeviceSummary(),
      referrerSource: telemetry.getReferrerSource(),
    });

    // No timer advance — critical event should flush synchronously right away
    expect(env.fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(env.fetchMock.mock.calls[0][1]?.body));
    expect(body.events[0].actionName).toBe('viewed_landing');
    expect(body.events[0].meta.deviceSummary).toContain('Chrome');
    expect(body.events[0].meta.referrerSource).toBeTruthy();
  });
});
