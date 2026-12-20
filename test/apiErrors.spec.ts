import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, fetchSession, isSessionNotFoundError } from '../src/lib/api';

describe('Deleted session 404 detection', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('throws ApiError with status 404 and matches isSessionNotFoundError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'Project session not found' }), { status: 404 }))
    );

    let caught: unknown = null;
    try {
      await fetchSession('deleted-session-id');
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(404);
    expect(isSessionNotFoundError(caught)).toBe(true);
    expect(isSessionNotFoundError(new ApiError('Server error', 500))).toBe(false);
    expect(isSessionNotFoundError(new TypeError('Failed to fetch'))).toBe(false);
  });
});
