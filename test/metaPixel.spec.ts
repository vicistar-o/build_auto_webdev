import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  META_PIXEL_ID,
  isMetaPixelAllowed,
  resetMetaPixelDedupForTests,
  setMetaPixelAllowedOverride,
  trackMetaAddToCart,
  trackMetaCompleteRegistration,
  trackMetaInitiateCheckout,
  trackMetaLead,
  trackMetaPurchase,
  trackMetaViewContent,
} from '../src/lib/metaPixel';

function installMockWindow(hostname: string, pathname: string) {
  const storage = new Map<string, string>();
  const fbq = vi.fn();
  const mockWindow = {
    location: { hostname, pathname },
    fbq,
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    },
  };
  vi.stubGlobal('window', mockWindow);
  return { fbq, storage };
}

describe('metaPixel', () => {
  beforeEach(() => {
    resetMetaPixelDedupForTests();
    setMetaPixelAllowedOverride(null);
  });

  afterEach(() => {
    setMetaPixelAllowedOverride(null);
    vi.unstubAllGlobals();
  });

  it('exports the expected Meta Pixel ID', () => {
    expect(META_PIXEL_ID).toBe('1302144065367017');
  });

  it('blocks firing on localhost and /admin routes', () => {
    const localMock = installMockWindow('localhost', '/');
    expect(isMetaPixelAllowed()).toBe(false);
    expect(trackMetaViewContent('sess_local_1', 'website')).toBe(false);
    expect(localMock.fbq).not.toHaveBeenCalled();

    const adminMock = installMockWindow('build.aliax.xyz', '/admin/funnel');
    expect(isMetaPixelAllowed()).toBe(false);
    expect(trackMetaLead('sess_admin_1', 'mobile_app', 'Admin Test')).toBe(false);
    expect(adminMock.fbq).not.toHaveBeenCalled();

    const prodMock = installMockWindow('build.aliax.xyz', '/');
    expect(isMetaPixelAllowed()).toBe(true);
    expect(trackMetaViewContent('sess_prod_1', 'website')).toBe(true);
    expect(prodMock.fbq).toHaveBeenCalledTimes(1);
  });

  it('fires ViewContent, CompleteRegistration, Lead, and InitiateCheckout with exact Meta-compliant params, eventID, and deduplication', () => {
    const { fbq } = installMockWindow('build.aliax.xyz', '/');
    const sessionId = 'sess_dedup_42';

    expect(trackMetaViewContent(sessionId, 'both')).toBe(true);
    expect(trackMetaViewContent(sessionId, 'both')).toBe(false);

    expect(trackMetaCompleteRegistration(sessionId, 'both', 'Acme App', 5000, 'NGN')).toBe(true);
    expect(trackMetaCompleteRegistration(sessionId, 'both', 'Acme App', 5000, 'NGN')).toBe(false);

    expect(trackMetaLead(sessionId, 'both', 'Acme App', 5000, 'NGN')).toBe(true);
    expect(trackMetaLead(sessionId, 'both', 'Acme App', 5000, 'NGN')).toBe(false);

    expect(trackMetaInitiateCheckout(sessionId, 5000, 'NGN', 'Acme App', 'both')).toBe(true);
    expect(trackMetaInitiateCheckout(sessionId, 5000, 'NGN', 'Acme App', 'both')).toBe(false);

    expect(fbq).toHaveBeenCalledTimes(4);
    expect(fbq).toHaveBeenNthCalledWith(
      1,
      'track',
      'ViewContent',
      {
        content_name: 'both',
        content_category: 'funnel_entry',
        content_type: 'product',
        content_ids: [sessionId],
      },
      { eventID: `ViewContent_${sessionId}` }
    );
    expect(fbq).toHaveBeenNthCalledWith(
      2,
      'track',
      'CompleteRegistration',
      {
        content_name: 'Acme App',
        status: 'blueprint_ready',
        value: 5000,
        currency: 'NGN',
      },
      { eventID: `CompleteRegistration_${sessionId}` }
    );
    expect(fbq).toHaveBeenNthCalledWith(
      3,
      'track',
      'Lead',
      {
        content_name: 'Acme App',
        content_category: 'both',
        value: 5000,
        currency: 'NGN',
      },
      { eventID: `Lead_${sessionId}` }
    );
    expect(fbq).toHaveBeenNthCalledWith(
      4,
      'track',
      'InitiateCheckout',
      {
        content_name: 'Acme App',
        content_category: 'both',
        content_type: 'product',
        content_ids: [sessionId],
        num_items: 1,
        value: 5000,
        currency: 'NGN',
      },
      { eventID: `InitiateCheckout_${sessionId}` }
    );
  });

  it('fires AddToCart with exact product params and eventID, deduplicates repeated calls, and blocks localhost / /admin', () => {
    const localMock = installMockWindow('localhost', '/');
    expect(trackMetaAddToCart('sess_atc_local', 'website', 5000, 'NGN', 'Local Site')).toBe(false);
    expect(localMock.fbq).not.toHaveBeenCalled();

    const adminMock = installMockWindow('build.aliax.xyz', '/admin');
    expect(trackMetaAddToCart('sess_atc_admin', 'website', 5000, 'NGN', 'Admin Site')).toBe(false);
    expect(adminMock.fbq).not.toHaveBeenCalled();

    const { fbq } = installMockWindow('build.aliax.xyz', '/');
    const sessionId = 'sess_atc_77';

    expect(trackMetaAddToCart(sessionId, 'website', 5000, 'NGN', 'Acme Store')).toBe(true);
    expect(trackMetaAddToCart(sessionId, 'website', 5000, 'NGN', 'Acme Store')).toBe(false);

    expect(fbq).toHaveBeenCalledTimes(1);
    expect(fbq).toHaveBeenCalledWith(
      'track',
      'AddToCart',
      {
        content_name: 'Acme Store',
        content_category: 'website',
        content_type: 'product',
        content_ids: [sessionId],
        value: 5000,
        currency: 'NGN',
      },
      { eventID: `AddToCart_${sessionId}` }
    );

    // Falls back safely to 5000 NGN and projectType if amount/currency/title are falsy
    const fallbackSession = 'sess_atc_fallback';
    expect(trackMetaAddToCart(fallbackSession, 'mobile_app', 0, '')).toBe(true);
    expect(fbq).toHaveBeenNthCalledWith(
      2,
      'track',
      'AddToCart',
      {
        content_name: 'mobile_app',
        content_category: 'mobile_app',
        content_type: 'product',
        content_ids: [fallbackSession],
        value: 5000,
        currency: 'NGN',
      },
      { eventID: `AddToCart_${fallbackSession}` }
    );
  });

  it('strictly refuses to fire Purchase unless paymentStatus === "paid", and fires once when paid', () => {
    const { fbq } = installMockWindow('build.aliax.xyz', '/project/acme-app');
    const sessionId = 'sess_pay_99';

    expect(trackMetaPurchase(sessionId, 'unpaid', 5000, 'NGN', 'Acme App')).toBe(false);
    expect(trackMetaPurchase(sessionId, 'proof_uploaded', 5000, 'NGN', 'Acme App')).toBe(false);
    expect(fbq).not.toHaveBeenCalled();

    expect(trackMetaPurchase(sessionId, 'paid', 5000, 'NGN', 'Acme App')).toBe(true);
    expect(trackMetaPurchase(sessionId, 'paid', 5000, 'NGN', 'Acme App')).toBe(false);

    expect(fbq).toHaveBeenCalledTimes(1);
    expect(fbq).toHaveBeenCalledWith(
      'track',
      'Purchase',
      {
        content_name: 'Acme App',
        content_type: 'product',
        content_ids: [sessionId],
        num_items: 1,
        value: 5000,
        currency: 'NGN',
      },
      { eventID: `Purchase_${sessionId}` }
    );
  });

  it('never throws into callers if window.fbq throws due to a blocker or IAB quirk', () => {
    const { fbq } = installMockWindow('build.aliax.xyz', '/');
    fbq.mockImplementationOnce(() => {
      throw new Error('fbq blocked');
    });
    expect(() => trackMetaViewContent('vis_throw_1', 'website')).not.toThrow();
    expect(trackMetaViewContent('vis_throw_1', 'website')).toBe(false);
    expect(fbq).toHaveBeenCalledTimes(1);
  });
});
