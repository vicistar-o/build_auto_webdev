import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface MockStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  clear: () => void;
  store: Map<string, string>;
}

function createMockStorage(): MockStorage {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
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

interface BrowserHarness {
  sessionStorage: MockStorage;
  replaceState: ReturnType<typeof vi.fn>;
  locationReplace: ReturnType<typeof vi.fn>;
  cachesDelete: ReturnType<typeof vi.fn>;
  swUnregister: ReturnType<typeof vi.fn>;
  setHref: (href: string) => void;
  setKorapayOpen: (open: boolean) => void;
  setHasModal: (open: boolean) => void;
  setActiveElement: (el: { tagName: string; isContentEditable?: boolean } | null) => void;
  setVisibilityState: (state: 'visible' | 'hidden') => void;
  dispatchWindowEvent: (type: string, event?: Record<string, unknown>) => void;
  dispatchDocEvent: (type: string) => void;
  getLastHistoryState: () => unknown;
}

function setupBrowserHarness(options?: {
  href?: string;
  historyState?: unknown;
  buildId?: string;
  swRegistrationsCount?: number;
  cacheNames?: string[];
  fetchImpl?: typeof fetch;
}): BrowserHarness {
  const sessionStorage = createMockStorage();
  let currentHref = options?.href ?? 'https://build.aliax.xyz/';
  let currentHistoryState = options?.historyState ?? { idx: 2, key: 'abc' };
  let korapayOpen = false;
  let hasModal = false;
  let activeElement: { tagName: string; isContentEditable?: boolean } | null = null;
  let visibilityState: 'visible' | 'hidden' = 'visible';

  const windowListeners = new Map<string, Array<(event: unknown) => void>>();
  const docListeners = new Map<string, Array<(event: unknown) => void>>();

  const replaceState = vi.fn((state: unknown, _title: string, url: string) => {
    currentHistoryState = state;
    currentHref = new URL(url, currentHref).toString();
  });

  const locationReplace = vi.fn((nextUrl: string) => {
    currentHref = nextUrl;
  });

  const cachesDelete = vi.fn(async () => true);
  const cacheNames = options?.cacheNames ?? ['stale-v1'];
  const cachesMock = {
    keys: vi.fn(async () => cacheNames),
    delete: cachesDelete,
  };

  const swUnregister = vi.fn(async () => true);
  const swRegs = Array.from({ length: options?.swRegistrationsCount ?? 0 }, () => ({
    unregister: swUnregister,
  }));

  const mockWindow = {
    sessionStorage,
    history: {
      get state() {
        return currentHistoryState;
      },
      replaceState,
    },
    location: {
      get href() {
        return currentHref;
      },
      get origin() {
        return new URL(currentHref).origin;
      },
      get pathname() {
        return new URL(currentHref).pathname;
      },
      get search() {
        return new URL(currentHref).search;
      },
      replace: locationReplace,
    },
    caches: cachesMock,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    setInterval: vi.fn(() => 1),
    clearInterval: vi.fn(),
    addEventListener(type: string, cb: (event: unknown) => void) {
      const list = windowListeners.get(type) ?? [];
      list.push(cb);
      windowListeners.set(type, list);
    },
    removeEventListener(type: string, cb: (event: unknown) => void) {
      const list = windowListeners.get(type) ?? [];
      windowListeners.set(
        type,
        list.filter((fn) => fn !== cb)
      );
    },
  };

  const mockDocument = {
    get visibilityState() {
      return visibilityState;
    },
    get activeElement() {
      return activeElement;
    },
    documentElement: {
      getAttribute(name: string) {
        if (name === 'data-korapay-open' && korapayOpen) return 'true';
        return null;
      },
    },
    querySelector(selector: string) {
      if (selector.includes('app-build-id')) {
        return options?.buildId ? { content: options.buildId } : null;
      }
      if (selector.includes('commitment-portal') || selector.includes('aria-modal')) {
        return hasModal ? {} : null;
      }
      return null;
    },
    addEventListener(type: string, cb: (event: unknown) => void) {
      const list = docListeners.get(type) ?? [];
      list.push(cb);
      docListeners.set(type, list);
    },
  };

  const mockNavigator = {
    serviceWorker: {
      getRegistrations: vi.fn(async () => swRegs),
    },
  };

  vi.stubGlobal('window', mockWindow);
  vi.stubGlobal('document', mockDocument);
  vi.stubGlobal('navigator', mockNavigator);
  vi.stubGlobal('__APP_BUILD_ID__', options?.buildId ?? 'build-v1');

  if (options?.fetchImpl) {
    vi.stubGlobal('fetch', options.fetchImpl);
  }

  return {
    sessionStorage,
    replaceState,
    locationReplace,
    cachesDelete,
    swUnregister,
    setHref: (href: string) => {
      currentHref = href;
    },
    setKorapayOpen: (open: boolean) => {
      korapayOpen = open;
    },
    setHasModal: (open: boolean) => {
      hasModal = open;
    },
    setActiveElement: (el) => {
      activeElement = el;
    },
    setVisibilityState: (state) => {
      visibilityState = state;
    },
    dispatchWindowEvent: (type: string, event: Record<string, unknown> = {}) => {
      for (const cb of windowListeners.get(type) ?? []) {
        cb({ preventDefault: vi.fn(), ...event });
      }
    },
    dispatchDocEvent: (type: string) => {
      for (const cb of docListeners.get(type) ?? []) {
        cb({});
      }
    },
    getLastHistoryState: () => currentHistoryState,
  };
}

async function flushAsync(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 10));
}

describe('appUpdater', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('strips _v query param while preserving other query params, hash, and history.state', async () => {
    const historyState = { usr: null, key: 'rr-key-1', idx: 3 };
    const harness = setupBrowserHarness({
      href: 'https://build.aliax.xyz/project/demo?reference=abc_123&_v=release-v4&fbclid=xyz#summary',
      historyState,
    });
    const mod = await import('../src/lib/appUpdater');

    mod.cleanVersionQueryParam();

    expect(harness.replaceState).toHaveBeenCalledTimes(1);
    expect(harness.replaceState).toHaveBeenCalledWith(
      historyState,
      '',
      '/project/demo?reference=abc_123&fbclid=xyz#summary'
    );
    expect(harness.getLastHistoryState()).toEqual(historyState);
  });

  it('detects busy states for focused form inputs, Korapay checkout, and open modals', async () => {
    const harness = setupBrowserHarness();
    const mod = await import('../src/lib/appUpdater');

    expect(mod.isUserBusy()).toBe(false);

    harness.setActiveElement({ tagName: 'INPUT' });
    expect(mod.isUserBusy()).toBe(true);

    harness.setActiveElement({ tagName: 'TEXTAREA' });
    expect(mod.isUserBusy()).toBe(true);

    harness.setActiveElement({ tagName: 'SELECT' });
    expect(mod.isUserBusy()).toBe(true);

    harness.setActiveElement({ tagName: 'DIV', isContentEditable: true });
    expect(mod.isUserBusy()).toBe(true);

    harness.setActiveElement({ tagName: 'BUTTON' });
    expect(mod.isUserBusy()).toBe(false);

    harness.setKorapayOpen(true);
    expect(mod.isUserBusy()).toBe(true);
    harness.setKorapayOpen(false);

    harness.setHasModal(true);
    expect(mod.isUserBusy()).toBe(true);
    harness.setHasModal(false);

    expect(mod.isUserBusy()).toBe(false);
  });

  it('does not reload when remote buildId matches local buildId', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ buildId: 'build-v1', builtAt: '2026-12-20T00:00:00Z' }), {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8' },
      })
    );
    const harness = setupBrowserHarness({ buildId: 'build-v1', fetchImpl: fetchMock });
    const mod = await import('../src/lib/appUpdater');

    const updated = await mod.checkForAppUpdate({ force: true });
    expect(updated).toBe(false);
    expect(harness.locationReplace).not.toHaveBeenCalled();
  });

  it('ignores non-JSON SPA fallback responses on /version.json', async () => {
    const fetchMock = vi.fn(async () =>
      new Response('<!doctype html><html></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })
    );
    const harness = setupBrowserHarness({ buildId: 'build-v1', fetchImpl: fetchMock });
    const mod = await import('../src/lib/appUpdater');

    const updated = await mod.checkForAppUpdate({ force: true });
    expect(updated).toBe(false);
    expect(harness.locationReplace).not.toHaveBeenCalled();
  });

  it('clears caches and performs _v location.replace when idle and new build exists, with 60s loop guard', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ buildId: 'release-v2', builtAt: '2026-12-20T00:00:00Z' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    const harness = setupBrowserHarness({
      href: 'https://build.aliax.xyz/?utm_source=meta',
      buildId: 'build-v1',
      fetchImpl: fetchMock,
      cacheNames: ['old-cache-1', 'old-cache-2'],
    });
    const mod = await import('../src/lib/appUpdater');

    const updated = await mod.checkForAppUpdate({ force: true });
    await flushAsync();

    expect(updated).toBe(true);
    expect(harness.cachesDelete).toHaveBeenCalledWith('old-cache-1');
    expect(harness.cachesDelete).toHaveBeenCalledWith('old-cache-2');
    expect(harness.locationReplace).toHaveBeenCalledTimes(1);
    expect(harness.locationReplace).toHaveBeenCalledWith(
      'https://build.aliax.xyz/?utm_source=meta&_v=release-v2'
    );

    // Subsequent check for same release within 60s must be blocked by loop guard
    const repeat = await mod.checkForAppUpdate({ force: true });
    expect(repeat).toBe(false);
    expect(harness.locationReplace).toHaveBeenCalledTimes(1);
  });

  it('defers reload with visible toast when busy, supports dismiss, and applies when safe', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ buildId: 'release-v3' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    const harness = setupBrowserHarness({ buildId: 'build-v1', fetchImpl: fetchMock });
    harness.setActiveElement({ tagName: 'INPUT' });
    const mod = await import('../src/lib/appUpdater');

    const updates: Array<{ buildId: string; visible: boolean } | null> = [];
    const unsubscribe = mod.subscribePendingUpdate((state) => updates.push(state));

    const updated = await mod.checkForAppUpdate({ force: true });
    expect(updated).toBe(true);
    expect(harness.locationReplace).not.toHaveBeenCalled();
    expect(updates.at(-1)).toEqual({ buildId: 'release-v3', visible: true });

    // Dismiss hides toast but preserves queued update
    mod.dismissPendingUpdate();
    expect(updates.at(-1)).toEqual({ buildId: 'release-v3', visible: false });

    // Still busy -> does not apply
    expect(mod.applyPendingUpdateIfSafe()).toBe(false);
    expect(harness.locationReplace).not.toHaveBeenCalled();

    // User finishes typing / closes modal -> applies cleanly
    harness.setActiveElement(null);
    expect(mod.applyPendingUpdateIfSafe()).toBe(true);
    await flushAsync();
    expect(harness.locationReplace).toHaveBeenCalledWith('https://build.aliax.xyz/?_v=release-v3');

    unsubscribe();
  });

  it('unregisters leftover service workers and clears caches only when found', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ buildId: 'build-v1' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    const harness = setupBrowserHarness({
      buildId: 'build-v1',
      swRegistrationsCount: 2,
      cacheNames: ['zombie-sw-cache'],
      fetchImpl: fetchMock,
    });
    const mod = await import('../src/lib/appUpdater');

    mod.initAppUpdater();
    await flushAsync();

    expect(harness.swUnregister).toHaveBeenCalledTimes(2);
    expect(harness.cachesDelete).toHaveBeenCalledWith('zombie-sw-cache');
  });

  it('guards repeated vite:preloadError and dynamic import failures with a 30s cooldown', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ buildId: 'build-v1' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    const harness = setupBrowserHarness({ buildId: 'build-v1', fetchImpl: fetchMock });
    const mod = await import('../src/lib/appUpdater');

    mod.initAppUpdater();
    await flushAsync();

    harness.dispatchWindowEvent('vite:preloadError');
    await flushAsync();
    expect(harness.locationReplace).toHaveBeenCalledTimes(1);

    // Rapid second preload/import failure must NOT trigger a second reload loop
    harness.dispatchWindowEvent('unhandledrejection', {
      reason: new Error('Failed to fetch dynamically imported module /assets/old.js'),
    });
    await flushAsync();
    expect(harness.locationReplace).toHaveBeenCalledTimes(1);
  });

  it('matches dynamic import and CSS preload error messages accurately', async () => {
    setupBrowserHarness();
    const mod = await import('../src/lib/appUpdater');

    expect(
      mod.isDynamicImportFailureMessage('Failed to fetch dynamically imported module: /assets/x.js')
    ).toBe(true);
    expect(mod.isDynamicImportFailureMessage('Importing a module script failed.')).toBe(true);
    expect(mod.isDynamicImportFailureMessage('Unable to preload CSS for /assets/x.css')).toBe(true);
    expect(mod.isDynamicImportFailureMessage('Network timeout calling /api/sessions')).toBe(false);
  });
});
