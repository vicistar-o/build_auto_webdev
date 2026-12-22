import type { ScopingTrack } from '../types';

export interface GeoAudioSources {
  primary: string;
  fallback: string;
  secondaryFallback?: string;
  variant: 'ng' | 'global' | 'custom';
}

const DEFAULT_AUDIO_URLS = new Set(['/audio/final-cta.mp3', '/audio/final-cta-ng.mp3']);
const preloadedUrls = new Set<string>();

/**
 * Resolves the primary (WebM/Opus) and universal fallback (MP3) audio sources
 * based on visitor country (`NG` vs `Global`), scoping track (`new_build` vs `audit_nda`),
 * or a custom admin-uploaded URL.
 */
export function resolveGeoAudioSources(
  visitorCountry?: string,
  configAudioUrl?: string,
  track: ScopingTrack = 'new_build'
): GeoAudioSources {
  const trimmedCustom = (configAudioUrl || '').trim();
  if (trimmedCustom && !DEFAULT_AUDIO_URLS.has(trimmedCustom)) {
    return {
      primary: trimmedCustom,
      fallback: trimmedCustom,
      variant: 'custom',
    };
  }

  const normalizedCountry = (visitorCountry || 'NG').trim().toUpperCase();
  const isNg = !normalizedCountry || normalizedCountry === 'NG';

  if (track === 'audit_nda') {
    if (isNg) {
      return {
        primary: '/audio/final-cta-audit-ng.webm',
        fallback: '/audio/final-cta-audit-ng.mp3',
        secondaryFallback: '/audio/final-cta-ng.mp3',
        variant: 'ng',
      };
    }
    return {
      primary: '/audio/final-cta-audit-global.webm',
      fallback: '/audio/final-cta-audit-global.mp3',
      secondaryFallback: '/audio/final-cta-global.mp3',
      variant: 'global',
    };
  }

  if (isNg) {
    return {
      primary: '/audio/final-cta-ng.webm',
      fallback: '/audio/final-cta-ng.mp3',
      variant: 'ng',
    };
  }

  return {
    primary: '/audio/final-cta-global.webm',
    fallback: '/audio/final-cta-global.mp3',
    variant: 'global',
  };
}

/**
 * Picks the best playable audio URL for the current browser/WebView.
 */
export function pickBestPlayableAudioUrl(sources: GeoAudioSources): string {
  if (sources.variant === 'custom') return sources.primary;
  if (typeof document === 'undefined') return sources.primary;

  try {
    const probe = document.createElement('audio');
    const canPlayOpus = probe.canPlayType('audio/webm; codecs="opus"');
    if (canPlayOpus === 'probably' || canPlayOpus === 'maybe') {
      return sources.primary;
    }
  } catch {
    // Fallback to MP3 if audio probe fails
  }

  return sources.fallback;
}

/**
 * Idempotently preloads the best geo-matched audio asset into browser cache
 * so playback and duration metadata are ready before Step 6.
 */
export function preloadGeoAudio(
  visitorCountry?: string,
  configAudioUrl?: string,
  track: ScopingTrack = 'new_build'
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const sources = resolveGeoAudioSources(visitorCountry, configAudioUrl, track);
  const bestUrl = pickBestPlayableAudioUrl(sources);
  if (!bestUrl || preloadedUrls.has(bestUrl)) return;
  preloadedUrls.add(bestUrl);

  try {
    const existingLink = document.head.querySelector(
      `link[rel="preload"][as="audio"][href="${bestUrl}"]`
    );
    if (!existingLink) {
      const link = document.createElement('link');
      link.rel = 'preload';
      link.as = 'audio';
      link.href = bestUrl;
      document.head.appendChild(link);
    }
  } catch {
    // Ignore DOM preload link errors
  }

  try {
    if (typeof fetch === 'function') {
      void fetch(bestUrl, { cache: 'force-cache' }).catch(() => {});
    }
  } catch {
    // Ignore fetch preload errors
  }

  try {
    const audio = new Audio(bestUrl);
    audio.preload = 'auto';
    audio.load();
  } catch {
    // Ignore Audio element preload errors
  }
}
