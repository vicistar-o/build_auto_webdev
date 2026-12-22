import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  STORAGE_ADMIN_PASSCODE_KEY,
  clearSavedAdminPasscode,
  isAdminAuthError,
  readSavedAdminPasscode,
  saveAdminPasscode,
} from '../src/lib/api';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

describe('Admin passcode persistent storage helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('saves, reads, trims, and clears admin passcode in localStorage', () => {
    const localStorage = createMemoryStorage();
    const sessionStorage = createMemoryStorage();
    sessionStorage.setItem(STORAGE_ADMIN_PASSCODE_KEY, 'legacy-session-code');

    vi.stubGlobal('window', { localStorage, sessionStorage });

    expect(readSavedAdminPasscode()).toBe('');

    saveAdminPasscode('  aliax-admin-2026  ');
    expect(localStorage.getItem(STORAGE_ADMIN_PASSCODE_KEY)).toBe('aliax-admin-2026');
    expect(readSavedAdminPasscode()).toBe('aliax-admin-2026');

    clearSavedAdminPasscode();
    expect(localStorage.getItem(STORAGE_ADMIN_PASSCODE_KEY)).toBeNull();
    expect(sessionStorage.getItem(STORAGE_ADMIN_PASSCODE_KEY)).toBeNull();
    expect(readSavedAdminPasscode()).toBe('');
  });

  it('clears saved passcode when saving an empty or whitespace string', () => {
    const localStorage = createMemoryStorage();
    const sessionStorage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage, sessionStorage });

    saveAdminPasscode('secret-123');
    expect(readSavedAdminPasscode()).toBe('secret-123');

    saveAdminPasscode('   ');
    expect(readSavedAdminPasscode()).toBe('');
    expect(localStorage.getItem(STORAGE_ADMIN_PASSCODE_KEY)).toBeNull();
  });

  it('fails safely when localStorage throws in restricted WebViews', () => {
    const throwingStorage = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
      removeItem() {
        throw new Error('SecurityError');
      },
    };
    vi.stubGlobal('window', {
      localStorage: throwingStorage,
      sessionStorage: throwingStorage,
    });

    expect(() => saveAdminPasscode('secret-123')).not.toThrow();
    expect(readSavedAdminPasscode()).toBe('');
    expect(() => clearSavedAdminPasscode()).not.toThrow();
  });

  it('detects 401/403 and unauthorized errors via isAdminAuthError', () => {
    expect(isAdminAuthError(new ApiError('Invalid admin passcode', 401))).toBe(true);
    expect(isAdminAuthError(new ApiError('Forbidden', 403))).toBe(true);
    expect(isAdminAuthError(new Error('Invalid admin passcode'))).toBe(true);
    expect(isAdminAuthError(new ApiError('Internal error', 500))).toBe(false);
    expect(isAdminAuthError(new TypeError('Failed to fetch'))).toBe(false);
  });
});
