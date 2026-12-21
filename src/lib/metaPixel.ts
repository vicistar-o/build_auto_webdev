export const META_PIXEL_ID = '1302144065367017';

type FbqFn = (
  command: 'init' | 'track' | 'trackCustom',
  eventName: string,
  params?: Record<string, unknown>,
  options?: { eventID?: string }
) => void;

declare global {
  interface Window {
    fbq?: FbqFn;
  }
}

const firedEventsMemory = new Set<string>();
let allowedOverrideForTests: (() => boolean) | null = null;

/**
 * Unit-test hook to override the hostname/pathname guard without mutating window.location.
 */
export function setMetaPixelAllowedOverride(fn: (() => boolean) | null): void {
  allowedOverrideForTests = fn;
}

/**
 * Unit-test helper to clear in-memory deduplication state between tests.
 */
export function resetMetaPixelDedupForTests(): void {
  firedEventsMemory.clear();
}

/**
 * Returns true ONLY on the live production funnel domain (`build.aliax.xyz`)
 * and never on `/admin` routes, `localhost`, or test runners.
 */
export function isMetaPixelAllowed(): boolean {
  if (allowedOverrideForTests) {
    return allowedOverrideForTests();
  }
  if (typeof window === 'undefined' || !window.location) {
    return false;
  }
  return (
    window.location.hostname === 'build.aliax.xyz' &&
    !window.location.pathname.startsWith('/admin')
  );
}

function hasFiredInSession(dedupKey: string): boolean {
  if (firedEventsMemory.has(dedupKey)) {
    return true;
  }
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem(dedupKey) === '1';
  } catch {
    return false;
  }
}

function markFiredInSession(dedupKey: string): void {
  firedEventsMemory.add(dedupKey);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(dedupKey, '1');
    }
  } catch {
    // Fallback to in-memory Set when storage is unavailable
  }
}

/**
 * Fires a Meta Pixel standard event with strict once-per-session deduplication
 * via localStorage + deterministic eventID.
 */
export function trackMetaEvent(
  eventName: string,
  sessionId: string,
  params?: Record<string, unknown>
): boolean {
  if (!sessionId || !isMetaPixelAllowed()) {
    return false;
  }
  if (typeof window === 'undefined' || typeof window.fbq !== 'function') {
    return false;
  }

  const dedupKey = `aliax_fbq_${eventName}_${sessionId}`;
  if (hasFiredInSession(dedupKey)) {
    return false;
  }

  const eventID = `${eventName}_${sessionId}`;
  markFiredInSession(dedupKey);
  try {
    window.fbq('track', eventName, params || {}, { eventID });
    return true;
  } catch {
    return false;
  }
}

function resolveSafeAmount(amount?: number): number {
  return typeof amount === 'number' && Number.isFinite(amount) && amount > 0 ? amount : 5000;
}

function resolveSafeCurrency(currency?: string): string {
  return (currency || '').trim().toUpperCase() || 'NGN';
}

export function trackMetaViewContent(sessionId: string, projectType: string): boolean {
  return trackMetaEvent('ViewContent', sessionId, {
    content_name: projectType,
    content_category: 'funnel_entry',
    content_type: 'product',
    content_ids: [sessionId],
  });
}

export function trackMetaCompleteRegistration(
  sessionId: string,
  projectType: string,
  projectTitle?: string,
  amount?: number,
  currency?: string
): boolean {
  return trackMetaEvent('CompleteRegistration', sessionId, {
    content_name: projectTitle || projectType,
    status: 'blueprint_ready',
    value: resolveSafeAmount(amount),
    currency: resolveSafeCurrency(currency),
  });
}

export function trackMetaLead(
  sessionId: string,
  projectType: string,
  projectTitle?: string,
  amount?: number,
  currency?: string
): boolean {
  return trackMetaEvent('Lead', sessionId, {
    content_name: projectTitle || projectType,
    content_category: projectType,
    value: resolveSafeAmount(amount),
    currency: resolveSafeCurrency(currency),
  });
}

export function trackMetaAddToCart(
  sessionId: string,
  projectType: string,
  amount: number,
  currency: string,
  projectTitle?: string
): boolean {
  return trackMetaEvent('AddToCart', sessionId, {
    content_name: projectTitle || projectType,
    content_category: projectType,
    content_type: 'product',
    content_ids: [sessionId],
    value: resolveSafeAmount(amount),
    currency: resolveSafeCurrency(currency),
  });
}

export function trackMetaInitiateCheckout(
  sessionId: string,
  amount: number,
  currency: string,
  projectTitle?: string,
  projectType?: string
): boolean {
  return trackMetaEvent('InitiateCheckout', sessionId, {
    content_name: projectTitle || 'Setup Deposit',
    content_category: projectType || 'setup_deposit',
    content_type: 'product',
    content_ids: [sessionId],
    num_items: 1,
    value: resolveSafeAmount(amount),
    currency: resolveSafeCurrency(currency),
  });
}

export function trackMetaPurchase(
  sessionId: string,
  paymentStatus: string,
  amount: number,
  currency: string,
  projectTitle?: string
): boolean {
  // HARD SAFETY GUARD: Purchase must ONLY fire for confirmed paid sessions
  if (paymentStatus !== 'paid') {
    return false;
  }
  return trackMetaEvent('Purchase', sessionId, {
    content_name: projectTitle || 'Setup Deposit',
    content_type: 'product',
    content_ids: [sessionId],
    num_items: 1,
    value: resolveSafeAmount(amount),
    currency: resolveSafeCurrency(currency),
  });
}
