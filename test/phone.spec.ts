import { describe, expect, it } from 'vitest';
import {
  formatNigerianPhoneDisplay,
  formatPhoneDisplay,
  getDefaultDialCode,
  isNigerianPhoneComplete,
  isValidInternationalOrNgPhone,
  isValidNigerianPhone,
  maskNigerianPhone,
  normalizePhoneForMarket,
  sanitizeNigerianPhoneInput,
  toWhatsAppDigits,
} from '../src/lib/phoneUtils';

describe('Nigerian phone number helpers', () => {
  it('prevents premature 10-digit auto-advance when number starts with 0', () => {
    expect(isNigerianPhoneComplete('0803860121')).toBe(false);
    expect(isNigerianPhoneComplete('08038601217')).toBe(true);
    expect(isValidNigerianPhone('08038601217')).toBe(true);
    expect(toWhatsAppDigits('08038601217')).toBe('2348038601217');
  });

  it('supports 10-digit numbers entered without leading 0', () => {
    expect(isNigerianPhoneComplete('7019437040')).toBe(true);
    expect(isValidNigerianPhone('7019437040')).toBe(true);
    expect(toWhatsAppDigits('7019437040')).toBe('2347019437040');
    expect(formatNigerianPhoneDisplay('7019437040')).toBe('+234 701 943 7040');
  });

  it('sanitizes +234 international input cleanly and caps at 11 digits with leading zero', () => {
    const clean = sanitizeNigerianPhoneInput('+234 903 743 0356');
    expect(clean).toBe('9037430356');
    expect(isValidNigerianPhone(clean)).toBe(true);
    expect(toWhatsAppDigits(clean)).toBe('2349037430356');

    expect(sanitizeNigerianPhoneInput('07019437040999')).toBe('07019437040');
    expect(maskNigerianPhone('07019437040')).toBe('+234 ••• ••• 7040');
  });

  it('validates and normalizes international numbers (+44, +1, +233, +254) alongside NG', () => {
    expect(getDefaultDialCode('NG')).toBe('+234');
    expect(getDefaultDialCode('GB')).toBe('+44');
    expect(getDefaultDialCode('US')).toBe('+1');
    expect(getDefaultDialCode('GH')).toBe('+233');
    expect(getDefaultDialCode('KE')).toBe('+254');

    expect(isValidInternationalOrNgPhone('+44 7700 900077', 'GB')).toBe(true);
    expect(normalizePhoneForMarket('+44 7700 900077', 'GB')).toBe('447700900077');
    expect(formatPhoneDisplay('+447700900077', 'GB')).toBe('+447700900077');

    expect(isValidInternationalOrNgPhone('+1 415 555 2671', 'US')).toBe(true);
    expect(normalizePhoneForMarket('+1 415 555 2671', 'US')).toBe('14155552671');

    expect(isValidInternationalOrNgPhone('+233 24 123 4567', 'GH')).toBe(true);
    expect(normalizePhoneForMarket('+233 24 123 4567', 'GH')).toBe('233241234567');

    expect(isValidInternationalOrNgPhone('+254 712 345678', 'KE')).toBe(true);
    expect(normalizePhoneForMarket('+254 712 345678', 'KE')).toBe('254712345678');

    // Too short international number should fail
    expect(isValidInternationalOrNgPhone('+44 123', 'GB')).toBe(false);
    // NG local format still works
    expect(isValidInternationalOrNgPhone('08038601217', 'NG')).toBe(true);
    expect(normalizePhoneForMarket('08038601217', 'NG')).toBe('2348038601217');
  });
});
