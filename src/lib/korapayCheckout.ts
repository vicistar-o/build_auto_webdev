const KORAPAY_SCRIPT_URL =
  'https://korablobstorage.blob.core.windows.net/modal-bucket/korapay-collections.min.js';

interface KorapayInitOptions {
  key: string;
  reference: string;
  amount: number;
  currency: string;
  customer: {
    name: string;
    email: string;
  };
  narration?: string;
  notification_url?: string;
  metadata?: Record<string, string>;
  channels?: string[];
  default_channel?: string;
  merchant_bears_cost?: boolean;
  onSuccess?: (data: { amount?: string; reference?: string; status?: string }) => void;
  onFailed?: (data: { amount?: string; reference?: string; status?: string }) => void;
  onError?: (err: unknown) => void;
  onPending?: () => void;
  onClose?: () => void;
}

declare global {
  interface Window {
    Korapay?: {
      initialize: (opts: KorapayInitOptions) => unknown;
      close?: () => void;
    };
  }
}

function sanitizeKorapayClientText(raw: string, fallback: string, maxLen = 60): string {
  const cleaned = (raw || '')
    .replace(/[!#$%&()*:;<=>?\]^[{|}~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
    .trim();
  return cleaned || fallback;
}

export function closeKorapayModal(): void {
  if (typeof document !== 'undefined') {
    document.documentElement.removeAttribute('data-korapay-open');
  }
  try {
    window.Korapay?.close?.();
  } catch {
    // Ignore close errors
  }
}

let scriptPromise: Promise<void> | null = null;

export function loadKorapayScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No browser window'));
  if (window.Korapay && typeof window.Korapay.initialize === 'function') {
    return Promise.resolve();
  }
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${KORAPAY_SCRIPT_URL}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Korapay script')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = KORAPAY_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Unable to load Korapay Checkout. Please check your network or use transfer receipt upload.'));
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export function isUnsupportedCurrencyKorapayError(err: unknown): boolean {
  const msg =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object'
      ? JSON.stringify(err)
      : '';
  return /currency|not\s*supported|not\s*enabled|invalid\s*currency/i.test(msg);
}

export async function openKorapayModal(params: {
  publicKey: string;
  reference: string;
  amountNgn: number;
  amount?: number;
  currency?: string;
  customerName: string;
  customerEmail: string;
  narration: string;
  notificationUrl?: string;
  metadata?: Record<string, string>;
  onBeforeOpen?: () => void;
  onSuccess: (data: { reference?: string; status?: string }) => void;
  onPending: () => void;
  onFailed: (data: { reference?: string; status?: string }) => void;
  onError?: (err: unknown) => void;
  onUnsupportedCurrency?: () => void;
  onClose: () => void;
}): Promise<void> {
  await loadKorapayScript();
  if (!window.Korapay || typeof window.Korapay.initialize !== 'function') {
    throw new Error('Korapay Checkout SDK did not initialize');
  }

  const currency = (params.currency || 'NGN').trim().toUpperCase() || 'NGN';
  const amount = Math.round(Number(params.amount ?? params.amountNgn));
  const isNgn = currency === 'NGN';

  document.documentElement.setAttribute('data-korapay-open', 'true');
  params.onBeforeOpen?.();

  const opts: KorapayInitOptions = {
    key: params.publicKey.trim(),
    reference: params.reference.trim(),
    amount,
    currency,
    customer: {
      name: sanitizeKorapayClientText(params.customerName, 'Aliax Client', 60),
      email: params.customerEmail.trim(),
    },
    narration: sanitizeKorapayClientText(params.narration, 'Aliax Services Stage-1 Setup', 80),
    channels: isNgn ? ['bank_transfer', 'pay_with_bank', 'card'] : ['card'],
    default_channel: isNgn ? 'bank_transfer' : 'card',
    merchant_bears_cost: true,
    onSuccess: (data) => {
      document.documentElement.removeAttribute('data-korapay-open');
      params.onSuccess(data || {});
    },
    onPending: () => {
      params.onPending();
    },
    onFailed: (data) => {
      document.documentElement.removeAttribute('data-korapay-open');
      if (!isNgn && params.onUnsupportedCurrency && isUnsupportedCurrencyKorapayError(data)) {
        params.onUnsupportedCurrency();
        return;
      }
      params.onFailed(data || {});
    },
    onError: (err) => {
      document.documentElement.removeAttribute('data-korapay-open');
      if (!isNgn && params.onUnsupportedCurrency && isUnsupportedCurrencyKorapayError(err)) {
        params.onUnsupportedCurrency();
        return;
      }
      params.onError?.(err);
    },
    onClose: () => {
      document.documentElement.removeAttribute('data-korapay-open');
      params.onClose();
    },
  };

  if (params.notificationUrl && params.notificationUrl.startsWith('https://')) {
    opts.notification_url = params.notificationUrl;
  }
  if (params.metadata && Object.keys(params.metadata).length > 0) {
    opts.metadata = params.metadata;
  }

  try {
    await Promise.resolve(window.Korapay.initialize(opts));
  } catch (err) {
    document.documentElement.removeAttribute('data-korapay-open');
    if (!isNgn && params.onUnsupportedCurrency && isUnsupportedCurrencyKorapayError(err)) {
      params.onUnsupportedCurrency();
      return;
    }
    throw err;
  }
}
