const META_IAB_UA_REGEX =
  /FBAN|FBAV|FB_IAB|FBIOS|FBDV|FBMD|Instagram|Messenger|Barcelona/i;
const ANDROID_UA_REGEX = /Android/i;
const IOS_UA_REGEX = /iPhone|iPad|iPod/i;

const EXCLUDED_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const IAB_STAY_PARAM = 'iab_stay';
const IAB_STAY_STORAGE_KEY = 'aliax_iab_stay';
const IAB_AUTO_TS_STORAGE_KEY = 'aliax_iab_auto_ts';
const AUTO_BREAKOUT_COOLDOWN_MS = 12000;
const FALLBACK_NAV_DELAY_MS = 120;

export interface BreakoutLocationLike {
  hostname: string;
  pathname: string;
  search: string;
}

function getDefaultUserAgent(): string {
  return typeof navigator !== 'undefined' ? navigator.userAgent : '';
}

function getDefaultLocation(): BreakoutLocationLike | undefined {
  if (typeof window === 'undefined' || !window.location) {
    return undefined;
  }
  return {
    hostname: window.location.hostname,
    pathname: window.location.pathname,
    search: window.location.search,
  };
}

function getDefaultHref(): string {
  return typeof window !== 'undefined' && window.location ? window.location.href : '';
}

function safeGetSessionItem(key: string): string | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSetSessionItem(key: string, value: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(key, value);
    }
  } catch {
    /* noop */
  }
}

/**
 * Detects Meta family In-App Browsers (Facebook, Instagram, Messenger, Threads).
 */
export function isMetaInAppBrowser(ua: string = getDefaultUserAgent()): boolean {
  return META_IAB_UA_REGEX.test(ua);
}

/**
 * Detects Android devices from User-Agent.
 */
export function isAndroidDevice(ua: string = getDefaultUserAgent()): boolean {
  return ANDROID_UA_REGEX.test(ua);
}

/**
 * Detects iOS devices (iPhone, iPad, iPod) from User-Agent.
 */
export function isIosDevice(ua: string = getDefaultUserAgent()): boolean {
  return IOS_UA_REGEX.test(ua);
}

/**
 * Returns true on local dev hosts, /admin routes, or when the user opted to stay in-app.
 */
export function isBreakoutExcludedHostOrRoute(
  loc: BreakoutLocationLike | undefined = getDefaultLocation(),
): boolean {
  if (safeGetSessionItem(IAB_STAY_STORAGE_KEY) === '1') {
    return true;
  }

  if (!loc) {
    return false;
  }

  const host = loc.hostname.toLowerCase();
  if (EXCLUDED_HOSTNAMES.has(host)) {
    return true;
  }

  if (loc.pathname === '/admin' || loc.pathname.startsWith('/admin/')) {
    return true;
  }

  try {
    const params = new URLSearchParams(loc.search);
    if (params.get(IAB_STAY_PARAM) === '1') {
      return true;
    }
  } catch {
    /* noop */
  }

  return false;
}

/**
 * Strips internal breakout query flags while preserving all funnel/ad tracking params and path.
 */
export function buildCleanExternalUrl(href: string = getDefaultHref()): string {
  if (!href) {
    return '';
  }

  try {
    const url = new URL(href);
    url.searchParams.delete(IAB_STAY_PARAM);
    return url.toString();
  } catch {
    return href;
  }
}

function buildAndroidIntentUrl(href: string | undefined, directives: string[]): string {
  const cleanUrl = buildCleanExternalUrl(href);
  if (!cleanUrl) {
    return '';
  }

  try {
    const url = new URL(cleanUrl);
    const scheme = url.protocol.replace(/:$/, '') || 'https';
    const hostAndPathAndQueryAndHash = `${url.host}${url.pathname}${url.search}${url.hash}`;
    return `intent://${hostAndPathAndQueryAndHash}#Intent;scheme=${scheme};${directives.join(';')};S.browser_fallback_url=${encodeURIComponent(cleanUrl)};end`;
  } catch {
    return cleanUrl;
  }
}

/**
 * Builds an Android Chrome Intent URI with S.browser_fallback_url for devices without Chrome.
 */
export function buildChromeIntentUrl(href?: string): string {
  return buildAndroidIntentUrl(href, ['package=com.android.chrome']);
}

/**
 * Builds a generic Android VIEW Intent URI without package lock so any default browser can open.
 */
export function buildGenericAndroidBrowserIntentUrl(href?: string): string {
  return buildAndroidIntentUrl(href, [
    'action=android.intent.action.VIEW',
    'category=android.intent.category.BROWSABLE',
  ]);
}

/**
 * Builds an iOS Safari breakout URL (supported on iOS 15-18 Safari).
 */
export function buildIosSafariBreakoutUrl(href?: string): string {
  const cleanUrl = buildCleanExternalUrl(href);
  return cleanUrl ? `x-safari-${cleanUrl}` : '';
}

/**
 * Returns true when Android Meta IAB breakout bridge should be displayed.
 */
export function shouldShowAndroidBreakout(
  ua?: string,
  loc?: BreakoutLocationLike,
): boolean {
  return (
    isAndroidDevice(ua) &&
    isMetaInAppBrowser(ua) &&
    !isBreakoutExcludedHostOrRoute(loc)
  );
}

/**
 * Returns true when iOS Meta IAB breakout banner should be displayed.
 */
export function shouldShowIosBreakoutBanner(
  ua?: string,
  loc?: BreakoutLocationLike,
): boolean {
  return (
    isIosDevice(ua) &&
    isMetaInAppBrowser(ua) &&
    !isBreakoutExcludedHostOrRoute(loc)
  );
}

/**
 * Attempts a rate-limited programmatic Chrome Intent breakout on Android Meta IAB.
 * Returns true whenever the Android Meta IAB bridge UI should be shown instead of mounting React.
 */
export function attemptAndroidChromeBreakout(): boolean {
  if (!shouldShowAndroidBreakout()) {
    return false;
  }

  const now = Date.now();
  const lastAttempt = Number(safeGetSessionItem(IAB_AUTO_TS_STORAGE_KEY) || 0);

  if (now - lastAttempt > AUTO_BREAKOUT_COOLDOWN_MS) {
    safeSetSessionItem(IAB_AUTO_TS_STORAGE_KEY, String(now));
    const chromeIntent = buildChromeIntentUrl();

    if (chromeIntent && typeof document !== 'undefined') {
      try {
        const anchor = document.createElement('a');
        anchor.href = chromeIntent;
        anchor.style.display = 'none';
        anchor.rel = 'noopener noreferrer';
        document.body?.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } catch {
        /* noop */
      }

      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          if (document.visibilityState === 'visible') {
            window.location.href = chromeIntent;
          }
        }, FALLBACK_NAV_DELAY_MS);
      }
    }
  }

  return true;
}
