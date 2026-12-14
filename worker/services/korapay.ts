import { computeHmacSha256Hex, timingSafeEqualStrings } from './security';
import type { ProjectSessionRow } from '../types';

export function sanitizeKorapayText(raw: string, fallback: string, maxLen = 80): string {
  const cleaned = (raw || '')
    .replace(/[!#$%&()*:;<=>?\]^[{|}~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
    .trim();
  return cleaned || fallback;
}

export function buildCustomerEmail(session: ProjectSessionRow): string {
  if (session.notif_method === 'email' && session.notif_contact.includes('@')) {
    return session.notif_contact.trim();
  }
  const refSlug = session.reference_code.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `client-${refSlug}@portal.aliax.xyz`;
}

export function buildKorapayReference(refCode: string): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const rand = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `KPY-${refCode}-${rand}`;
}

export interface KorapayVerifyResult {
  verified: boolean;
  status: string;
  amount: number;
  currency: string;
  channel: string;
  rawPayload: Record<string, unknown>;
  error?: string;
}

export async function verifyKorapayChargeServerSide(
  reference: string,
  secretKey: string,
  expectedAmountNgn: number
): Promise<KorapayVerifyResult> {
  const url = `https://api.korapay.com/merchant/api/v1/charges/${encodeURIComponent(reference)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      Accept: 'application/json',
    },
  });

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const data = (payload.data || {}) as Record<string, unknown>;
  const status = String(data.status || '').toLowerCase();
  const transactionStatus = String(data.transaction_status || data.status || '').toLowerCase();
  const currency = String(data.currency || '').toUpperCase();
  const amount = Number(data.amount || data.amount_paid || 0);
  const channel = String(data.payment_method || data.channel || 'bank_transfer');

  const ok =
    res.ok &&
    payload.status === true &&
    status === 'success' &&
    transactionStatus !== 'underpaid' &&
    currency === 'NGN' &&
    amount >= expectedAmountNgn;

  return {
    verified: ok,
    status: status || (res.ok ? 'unknown' : 'failed'),
    amount,
    currency,
    channel,
    rawPayload: payload,
    error: ok ? undefined : String(payload.message || 'Transaction not confirmed successful yet'),
  };
}

export async function verifyKorapayWebhookSignature(
  dataObject: Record<string, unknown>,
  signatureHeader: string,
  secretKey: string
): Promise<boolean> {
  if (!signatureHeader || !secretKey) return false;
  const serialized = JSON.stringify(dataObject);
  const expectedHex = await computeHmacSha256Hex(serialized, secretKey);
  return timingSafeEqualStrings(expectedHex.toLowerCase(), signatureHeader.trim().toLowerCase());
}
