import { describe, expect, it } from 'vitest';
import { resolveGeoAudioSources } from '../src/lib/geoAudio';

describe('resolveGeoAudioSources', () => {
  it('returns Nigerian audio sources for NG and empty/undefined country', () => {
    expect(resolveGeoAudioSources('NG', '/audio/final-cta.mp3')).toEqual({
      primary: '/audio/final-cta-ng.webm',
      fallback: '/audio/final-cta-ng.mp3',
      variant: 'ng',
    });

    expect(resolveGeoAudioSources(' ng ', undefined)).toEqual({
      primary: '/audio/final-cta-ng.webm',
      fallback: '/audio/final-cta-ng.mp3',
      variant: 'ng',
    });

    expect(resolveGeoAudioSources('', '')).toEqual({
      primary: '/audio/final-cta-ng.webm',
      fallback: '/audio/final-cta-ng.mp3',
      variant: 'ng',
    });

    expect(resolveGeoAudioSources(undefined, '/audio/final-cta.mp3')).toEqual({
      primary: '/audio/final-cta-ng.webm',
      fallback: '/audio/final-cta-ng.mp3',
      variant: 'ng',
    });
  });

  it('returns Global audio sources for non-NG countries (GB, US, GH)', () => {
    for (const country of ['GB', 'US', 'GH', 'gb']) {
      for (const defaultUrl of ['/audio/final-cta.mp3', '/audio/final-cta-ng.mp3', '']) {
        expect(resolveGeoAudioSources(country, defaultUrl)).toEqual({
          primary: '/audio/final-cta-global.webm',
          fallback: '/audio/final-cta-global.mp3',
          variant: 'global',
        });
      }
    }
  });

  it('respects custom admin-uploaded /api/media/... audio override regardless of country', () => {
    const customUrl = '/api/media/audio/custom-cta-1700000000.mp3';

    expect(resolveGeoAudioSources('NG', customUrl)).toEqual({
      primary: customUrl,
      fallback: customUrl,
      variant: 'custom',
    });

    expect(resolveGeoAudioSources('GB', customUrl)).toEqual({
      primary: customUrl,
      fallback: customUrl,
      variant: 'custom',
    });
  });

  it('returns Track B audit_nda audio sources with graceful standard secondaryFallback', () => {
    expect(resolveGeoAudioSources('NG', '/audio/final-cta-ng.mp3', 'audit_nda')).toEqual({
      primary: '/audio/final-cta-audit-ng.webm',
      fallback: '/audio/final-cta-audit-ng.mp3',
      secondaryFallback: '/audio/final-cta-ng.mp3',
      variant: 'ng',
    });

    expect(resolveGeoAudioSources('GB', '/audio/final-cta-ng.mp3', 'audit_nda')).toEqual({
      primary: '/audio/final-cta-audit-global.webm',
      fallback: '/audio/final-cta-audit-global.mp3',
      secondaryFallback: '/audio/final-cta-global.mp3',
      variant: 'global',
    });
  });
});
