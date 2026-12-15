import { describe, expect, it } from 'vitest';
import {
  buildChromeIntentUrl,
  buildGenericAndroidBrowserIntentUrl,
  buildIosSafariBreakoutUrl,
  isMetaInAppBrowser,
  shouldShowAndroidBreakout,
  shouldShowIosBreakoutBanner,
} from '../src/lib/metaBreakout';
import {
  pickHighestCommitmentStep,
  resolvePeakCommitmentStep,
} from '../src/lib/flowHistoryLadder';

const ANDROID_FB_IAB_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/128.0.6613.127 Mobile Safari/537.36 [FBAN/EMA;FBLC/en_US;FBAV/430.0.0.29.109;]';
const ANDROID_IG_IAB_UA =
  'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/128.0.6613.127 Mobile Safari/537.36 Instagram 350.0.0.45.93 Android';
const IOS_IG_IAB_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21G80 Instagram 350.0.0.45.93 (iPhone15,2; iOS 17_6; en_US)';
const IOS_FB_IAB_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21G80 [FBAN/FBIOS;FBAV/480.0.0.45.107;FBDV/iPhone15,2;]';
const ANDROID_CHROME_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.6613.127 Mobile Safari/537.36';
const IOS_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1';

const PROD_LOC = {
  hostname: 'build.aliax.xyz',
  pathname: '/',
  search: '?fbclid=IwAR0abc123&utm_source=meta',
};

describe('Meta In-App Browser Breakout & Peak Resume Ladder', () => {
  it('detects Meta IAB user agents and distinguishes Android vs iOS breakout eligibility', () => {
    expect(isMetaInAppBrowser(ANDROID_FB_IAB_UA)).toBe(true);
    expect(isMetaInAppBrowser(ANDROID_IG_IAB_UA)).toBe(true);
    expect(isMetaInAppBrowser(IOS_IG_IAB_UA)).toBe(true);
    expect(isMetaInAppBrowser(IOS_FB_IAB_UA)).toBe(true);
    expect(isMetaInAppBrowser(ANDROID_CHROME_UA)).toBe(false);
    expect(isMetaInAppBrowser(IOS_SAFARI_UA)).toBe(false);

    expect(shouldShowAndroidBreakout(ANDROID_FB_IAB_UA, PROD_LOC)).toBe(true);
    expect(shouldShowAndroidBreakout(ANDROID_IG_IAB_UA, PROD_LOC)).toBe(true);
    expect(shouldShowAndroidBreakout(IOS_IG_IAB_UA, PROD_LOC)).toBe(false);
    expect(shouldShowAndroidBreakout(ANDROID_CHROME_UA, PROD_LOC)).toBe(false);

    expect(shouldShowIosBreakoutBanner(IOS_IG_IAB_UA, PROD_LOC)).toBe(true);
    expect(shouldShowIosBreakoutBanner(IOS_FB_IAB_UA, PROD_LOC)).toBe(true);
    expect(shouldShowIosBreakoutBanner(ANDROID_FB_IAB_UA, PROD_LOC)).toBe(false);
    expect(shouldShowIosBreakoutBanner(IOS_SAFARI_UA, PROD_LOC)).toBe(false);
  });

  it('excludes localhost, /admin routes, and ?iab_stay=1 from breakout', () => {
    const localhostLoc = { hostname: 'localhost', pathname: '/', search: '' };
    const loopbackLoc = { hostname: '127.0.0.1', pathname: '/', search: '' };
    const adminLoc = { hostname: 'build.aliax.xyz', pathname: '/admin', search: '' };
    const adminSubLoc = { hostname: 'build.aliax.xyz', pathname: '/admin/sessions', search: '' };
    const stayLoc = { hostname: 'build.aliax.xyz', pathname: '/', search: '?fbclid=xyz&iab_stay=1' };

    for (const loc of [localhostLoc, loopbackLoc, adminLoc, adminSubLoc, stayLoc]) {
      expect(shouldShowAndroidBreakout(ANDROID_FB_IAB_UA, loc)).toBe(false);
      expect(shouldShowIosBreakoutBanner(IOS_IG_IAB_UA, loc)).toBe(false);
    }
  });

  it('builds Chrome and generic Android intent URLs preserving tracking params, path, fallback, and stripping iab_stay', () => {
    const rawHref =
      'https://build.aliax.xyz/project/wrightsville-cbt?fbclid=IwAR999&utm_source=ig&utm_campaign=launch&iab_stay=1';

    const chromeIntent = buildChromeIntentUrl(rawHref);
    expect(chromeIntent.startsWith('intent://build.aliax.xyz/project/wrightsville-cbt?')).toBe(true);
    expect(chromeIntent).toContain('fbclid=IwAR999');
    expect(chromeIntent).toContain('utm_source=ig');
    expect(chromeIntent).toContain('utm_campaign=launch');
    expect(chromeIntent).not.toContain('iab_stay');
    expect(chromeIntent).toContain('package=com.android.chrome');
    expect(chromeIntent).toContain(
      `S.browser_fallback_url=${encodeURIComponent(
        'https://build.aliax.xyz/project/wrightsville-cbt?fbclid=IwAR999&utm_source=ig&utm_campaign=launch'
      )}`
    );

    const genericIntent = buildGenericAndroidBrowserIntentUrl(rawHref);
    expect(genericIntent.startsWith('intent://build.aliax.xyz/project/wrightsville-cbt?')).toBe(true);
    expect(genericIntent).toContain('action=android.intent.action.VIEW');
    expect(genericIntent).toContain('category=android.intent.category.BROWSABLE');
    expect(genericIntent).toContain('fbclid=IwAR999');
    expect(genericIntent).not.toContain('iab_stay');
    expect(genericIntent).toContain('S.browser_fallback_url=');
  });

  it('builds x-safari-https:// breakout URL for iOS Safari while stripping iab_stay', () => {
    const rawHref = 'https://build.aliax.xyz/project/my-app?fbclid=abc&iab_stay=1';
    expect(buildIosSafariBreakoutUrl(rawHref)).toBe(
      'x-safari-https://build.aliax.xyz/project/my-app?fbclid=abc'
    );
  });

  it('pickHighestCommitmentStep and resolvePeakCommitmentStep never downgrade peak and infer from filled fields', () => {
    expect(pickHighestCommitmentStep('ownership_setup', 'final_commitment', 'notif_input')).toBe(
      'final_commitment'
    );
    expect(pickHighestCommitmentStep('workspace_verifying', 'ownership_setup')).toBe(
      'workspace_confirm'
    );
    expect(pickHighestCommitmentStep(null, undefined, '')).toBeNull();

    expect(
      resolvePeakCommitmentStep({
        funnelStep: 'ownership_setup',
        maxVisitedStep: 'final_commitment',
        ownershipMode: 'managed_business_ownership',
        ownerName: 'Adaeze',
        notifContact: '2348012345678',
        launchTimeline: 'Within 2 weeks',
        budgetRange: '₦250k – ₦450k',
      })
    ).toBe('final_commitment');

    expect(
      resolvePeakCommitmentStep({
        funnelStep: 'ownership_setup',
        maxVisitedStep: null,
        ownershipMode: 'managed_business_ownership',
        ownerName: 'Adaeze',
        notifContact: '2348012345678',
        launchTimeline: null,
        budgetRange: null,
      })
    ).toBe('launch_timeline');

    expect(
      resolvePeakCommitmentStep(
        {
          funnelStep: 'workspace_entry',
          maxVisitedStep: 'notif_select',
          ownershipMode: null,
          ownerName: null,
          notifContact: null,
          launchTimeline: null,
          budgetRange: null,
        },
        'budget_select'
      )
    ).toBe('budget_select');
  });
});
