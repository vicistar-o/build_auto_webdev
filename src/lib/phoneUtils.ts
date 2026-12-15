export function sanitizeNigerianPhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('234') && digits.length > 10) {
    digits = digits.slice(3);
  }
  const maxLen = digits.startsWith('0') ? 11 : 10;
  return digits.slice(0, maxLen);
}

export function isNigerianPhoneComplete(digits: string): boolean {
  if (!digits) return false;
  if (digits.startsWith('0')) {
    return digits.length === 11;
  }
  return digits.length === 10;
}

export function isValidNigerianPhone(digits: string): boolean {
  const normalized = toWhatsAppDigits(digits);
  return /^234[789][01]\d{8}$/.test(normalized) || /^234\d{10}$/.test(normalized);
}

export function toWhatsAppDigits(digits: string): string {
  let clean = digits.replace(/\D/g, '');
  if (clean.startsWith('234') && clean.length === 13) {
    return clean;
  }
  if (clean.startsWith('0') && clean.length === 11) {
    clean = clean.slice(1);
  }
  if (clean.length === 10) {
    return `234${clean}`;
  }
  return clean;
}

export function formatNigerianPhoneDisplay(digits: string): string {
  const wa = toWhatsAppDigits(digits);
  if (wa.startsWith('234') && wa.length === 13) {
    const local = wa.slice(3);
    return `+234 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  if (digits) {
    return `+234 ${digits}`;
  }
  return '';
}

export function maskNigerianPhone(digits: string): string {
  const wa = toWhatsAppDigits(digits);
  if (wa.length >= 4) {
    return `+234 ••• ••• ${wa.slice(-4)}`;
  }
  return '+234 ••••••••';
}

const COUNTRY_DIAL_CODES: Record<string, string> = {
  NG: '+234',
  GB: '+44',
  US: '+1',
  CA: '+1',
  GH: '+233',
  KE: '+254',
  ZA: '+27',
  DE: '+49',
  FR: '+33',
  NL: '+31',
  IE: '+353',
  ES: '+34',
  IT: '+39',
  AU: '+61',
};

export function getDefaultDialCode(visitorCountry?: string | null): string {
  const code = (visitorCountry || 'NG').trim().toUpperCase().slice(0, 2) || 'NG';
  return COUNTRY_DIAL_CODES[code] || '+234';
}

export function normalizePhoneForMarket(input: string, visitorCountry?: string | null): string {
  const trimmed = (input || '').trim();
  const country = (visitorCountry || 'NG').trim().toUpperCase().slice(0, 2) || 'NG';
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (!digitsOnly) return '';

  // Explicit international prefix (+...)
  if (trimmed.startsWith('+')) {
    // Handle Nigeria +234 080... accidental leading zero
    if (digitsOnly.startsWith('2340') && digitsOnly.length === 14) {
      return `234${digitsOnly.slice(4)}`;
    }
    return digitsOnly;
  }

  if (country === 'NG') {
    return toWhatsAppDigits(digitsOnly);
  }

  const dialDigits = getDefaultDialCode(country).replace(/\D/g, '');
  if (dialDigits && digitsOnly.startsWith(dialDigits) && digitsOnly.length >= 9) {
    return digitsOnly;
  }

  // Strip national trunk zero when user enters local format (e.g. 07911123456 in GB)
  const local = digitsOnly.startsWith('0') ? digitsOnly.slice(1) : digitsOnly;
  if (dialDigits && local.length >= 7 && local.length <= 12) {
    return `${dialDigits}${local}`;
  }

  return digitsOnly;
}

export function isValidInternationalOrNgPhone(
  input: string,
  visitorCountry?: string | null
): boolean {
  const trimmed = (input || '').trim();
  if (!trimmed) return false;
  const country = (visitorCountry || 'NG').trim().toUpperCase().slice(0, 2) || 'NG';
  const normalized = normalizePhoneForMarket(trimmed, country);

  // If Nigeria and not explicitly prefixed with a non-234 international code, enforce NG rules
  if (country === 'NG' && (!trimmed.startsWith('+') || normalized.startsWith('234'))) {
    return isValidNigerianPhone(normalized);
  }

  return /^[1-9]\d{6,14}$/.test(normalized);
}

export function formatPhoneDisplay(input: string, visitorCountry?: string | null): string {
  const normalized = normalizePhoneForMarket(input, visitorCountry);
  if (!normalized) return '';
  if (normalized.startsWith('234') && normalized.length === 13) {
    return formatNigerianPhoneDisplay(normalized);
  }
  return `+${normalized}`;
}

export function maskPhoneDisplay(input: string, visitorCountry?: string | null): string {
  const normalized = normalizePhoneForMarket(input, visitorCountry);
  if (normalized.startsWith('234') && normalized.length === 13) {
    return maskNigerianPhone(normalized);
  }
  if (normalized.length >= 4) {
    return `+${normalized.slice(0, Math.min(3, normalized.length - 4))} ••• ${normalized.slice(-4)}`;
  }
  return '+••• ••••••••';
}
