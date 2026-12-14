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
