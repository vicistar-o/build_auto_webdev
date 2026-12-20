const RELOADED_BUILD_KEY = 'app_reloaded_build_id';
const RELOADED_AT_KEY = 'app_reloaded_build_at';
const ASSET_RECOVER_KEY = 'app_asset_recover_at';

const POLL_INTERVAL_MS = 60_000;
const MIN_CHECK_GAP_MS = 15_000;
const RELOAD_COOLDOWN_MS = 60_000;
const ASSET_RECOVER_COOLDOWN_MS = 30_000;
const FETCH_TIMEOUT_MS = 8_000;
const CACHE_CLEAR_TIMEOUT_MS = 1_500;

export interface PendingUpdateState {
  buildId: string;
  visible: boolean;
}

type PendingUpdateListener = (state: PendingUpdateState | null) => void;

interface VersionManifest {
  buildId?: unknown;
  builtAt?: unknown;
}

let initialized = false;
let inFlightCheck: Promise<boolean> | null = null;
let lastCheckedAt = 0;
let pendingBuildId: string | null = null;
let dismissedBuildId: string | null = null;
let isReloading = false;
let memoryReloadedBuildId: string | null = null;
let memoryReloadedAt = 0;
let memoryAssetRecoverAt = 0;

const listeners = new Set<PendingUpdateListener>();

function emitPendingUpdate(): void {
  const snapshot: PendingUpdateState | null = pendingBuildId
    ? { buildId: pendingBuildId, visible: dismissedBuildId !== pendingBuildId }
    : null;
  listeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribePendingUpdate(listener: PendingUpdateListener): () => void {
  listeners.add(listener);
  listener(
    pendingBuildId
      ? { buildId: pendingBuildId, visible: dismissedBuildId !== pendingBuildId }
      : null
  );
  return () => {
    listeners.delete(listener);
  };
}

export function getLocalBuildId(): string {
  if (typeof __APP_BUILD_ID__ === 'string' && __APP_BUILD_ID__.length > 0) {
    return __APP_BUILD_ID__;
  }
  if (typeof document !== 'undefined') {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="app-build-id"]');
    if (meta?.content) {
      return meta.content.trim();
    }
  }
  return '';
}

export function cleanVersionQueryParam(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('_v')) return;
    url.searchParams.delete('_v');
    const search = url.searchParams.toString();
    const clean = `${url.pathname}${search ? `?${search}` : ''}${url.hash}`;
    // Preserve window.history.state so React Router internal state stays intact
    window.history.replaceState(window.history.state, '', clean);
  } catch {
    // Ignore history API restrictions
  }
}

export function isUserBusy(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return false;
  }

  // Active Korapay payment popup
  if (document.documentElement.getAttribute('data-korapay-open') === 'true') {
    return true;
  }

  // Active Stage 4 commitment / checkout portal or any modal dialog
  if (document.querySelector('.commitment-portal, [aria-modal="true"]')) {
    return true;
  }

  const active = document.activeElement as HTMLElement | null;
  if (!active || typeof active.tagName !== 'string') return false;
  const tag = active.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  return Boolean(active.isContentEditable);
}

function wasRecentlyReloadedFor(buildId: string): boolean {
  const now = Date.now();
  if (memoryReloadedBuildId === buildId && memoryReloadedAt && now - memoryReloadedAt < RELOAD_COOLDOWN_MS) {
    return true;
  }
  try {
    const lastId = window.sessionStorage.getItem(RELOADED_BUILD_KEY);
    const lastAt = Number(window.sessionStorage.getItem(RELOADED_AT_KEY) || '0');
    if (lastId === buildId && lastAt && now - lastAt < RELOAD_COOLDOWN_MS) {
      return true;
    }
  } catch {
    // Ignore sessionStorage errors
  }
  return false;
}

function markReloadedFor(buildId: string): void {
  const now = Date.now();
  memoryReloadedBuildId = buildId;
  memoryReloadedAt = now;
  try {
    window.sessionStorage.setItem(RELOADED_BUILD_KEY, buildId);
    window.sessionStorage.setItem(RELOADED_AT_KEY, String(now));
  } catch {
    // Ignore sessionStorage errors
  }
}

function canAttemptAssetRecovery(): boolean {
  const now = Date.now();
  if (memoryAssetRecoverAt && now - memoryAssetRecoverAt < ASSET_RECOVER_COOLDOWN_MS) {
    return false;
  }
  try {
    const last = Number(window.sessionStorage.getItem(ASSET_RECOVER_KEY) || '0');
    if (last && now - last < ASSET_RECOVER_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(ASSET_RECOVER_KEY, String(now));
  } catch {
    // Ignore sessionStorage errors and rely on in-memory guard
  }
  memoryAssetRecoverAt = now;
  return true;
}

function clearBrowserCachesBestEffort(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window) || !window.caches) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = window.setTimeout(finish, CACHE_CLEAR_TIMEOUT_MS);
    window.caches
      .keys()
      .then((names) => Promise.all(names.map((n) => window.caches.delete(n).catch(() => false))))
      .catch(() => undefined)
      .finally(() => {
        window.clearTimeout(timer);
        finish();
      });
  });
}

function unregisterServiceWorkersBestEffort(): void {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    void navigator.serviceWorker
      .getRegistrations()
      .then(async (regs) => {
        if (!regs.length) return;
        await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
        await clearBrowserCachesBestEffort();
      })
      .catch(() => undefined);
  } catch {
    // Ignore SW cleanup errors
  }
}

function forceCacheBustReload(
  targetBuildId: string,
  options?: { bypassGuard?: boolean; isAssetRecovery?: boolean }
): boolean {
  if (typeof window === 'undefined' || isReloading) return false;

  const bypassGuard = Boolean(options?.bypassGuard);
  const isAssetRecovery = Boolean(options?.isAssetRecovery);

  if (!bypassGuard) {
    if (isAssetRecovery) {
      if (!canAttemptAssetRecovery()) return false;
    } else if (wasRecentlyReloadedFor(targetBuildId)) {
      return false;
    }
  }

  isReloading = true;

  if (isAssetRecovery) {
    memoryAssetRecoverAt = Date.now();
    try {
      window.sessionStorage.setItem(ASSET_RECOVER_KEY, String(memoryAssetRecoverAt));
    } catch {
      // Ignore sessionStorage errors
    }
  } else {
    markReloadedFor(targetBuildId);
  }

  pendingBuildId = null;
  dismissedBuildId = null;
  emitPendingUpdate();

  const url = new URL(window.location.href);
  url.searchParams.set('_v', targetBuildId || Date.now().toString(36));

  void clearBrowserCachesBestEffort().finally(() => {
    window.location.replace(url.toString());
  });
  return true;
}

export function dismissPendingUpdate(): void {
  if (!pendingBuildId) return;
  dismissedBuildId = pendingBuildId;
  emitPendingUpdate();
}

function isDevMode(): boolean {
  return Boolean(import.meta.env.DEV && import.meta.env.MODE !== 'test');
}

export function applyPendingUpdateNow(): boolean {
  if (!pendingBuildId || isDevMode()) return false;
  return forceCacheBustReload(pendingBuildId, { bypassGuard: true });
}

export function applyPendingUpdateIfSafe(): boolean {
  if (!pendingBuildId || isDevMode()) return false;
  if (isUserBusy()) return false;
  return forceCacheBustReload(pendingBuildId);
}

export function isDynamicImportFailureMessage(msg: string): boolean {
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Unable to preload CSS')
  );
}

export async function checkForAppUpdate(options?: { force?: boolean }): Promise<boolean> {
  if (isDevMode() || typeof window === 'undefined') {
    return false;
  }

  const force = Boolean(options?.force);
  const now = Date.now();
  if (!force && now - lastCheckedAt < MIN_CHECK_GAP_MS) {
    return Boolean(pendingBuildId);
  }

  if (inFlightCheck) {
    return inFlightCheck;
  }

  lastCheckedAt = now;

  inFlightCheck = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
      : null;

    try {
      const response = await fetch(`/version.json?t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller?.signal,
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
      });

      if (!response.ok) return false;

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return false;

      const manifest = (await response.json()) as VersionManifest;
      const remoteBuildId =
        typeof manifest?.buildId === 'string' ? manifest.buildId.trim() : '';
      const localBuildId = getLocalBuildId();

      if (!remoteBuildId || !localBuildId) return false;

      if (remoteBuildId === localBuildId) {
        if (pendingBuildId !== null) {
          pendingBuildId = null;
          dismissedBuildId = null;
          emitPendingUpdate();
        }
        return false;
      }

      if (wasRecentlyReloadedFor(remoteBuildId)) {
        return false;
      }

      if (isUserBusy()) {
        if (pendingBuildId !== remoteBuildId) {
          pendingBuildId = remoteBuildId;
          dismissedBuildId = null;
          emitPendingUpdate();
        }
        return true;
      }

      return forceCacheBustReload(remoteBuildId);
    } catch {
      return false;
    } finally {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      inFlightCheck = null;
    }
  })();

  return inFlightCheck;
}

export function initAppUpdater(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  cleanVersionQueryParam();
  unregisterServiceWorkersBestEffort();

  if (isDevMode()) {
    return;
  }

  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    forceCacheBustReload(`chunk-${Date.now().toString(36)}`, { isAssetRecovery: true });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const msg =
      event.reason instanceof Error ? event.reason.message : String(event.reason || '');
    if (isDynamicImportFailureMessage(msg)) {
      forceCacheBustReload(`import-${Date.now().toString(36)}`, { isAssetRecovery: true });
    }
  });

  void checkForAppUpdate({ force: true });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate({ force: true });
    }
  });

  window.addEventListener('focus', () => {
    void checkForAppUpdate();
  });

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      void checkForAppUpdate({ force: true });
    }
  });

  window.addEventListener('online', () => {
    void checkForAppUpdate({ force: true });
  });

  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate();
    }
  }, POLL_INTERVAL_MS);
}
