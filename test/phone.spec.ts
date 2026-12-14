import { describe, expect, it } from 'vitest';
import {
  formatNigerianPhoneDisplay,
  isNigerianPhoneComplete,
  isValidNigerianPhone,
  maskNigerianPhone,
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
});
