export type SupportedStage4Currency = 'NGN' | 'GBP' | 'USD' | 'EUR' | 'GHS' | 'KES' | 'ZAR';

export const LAUNCH_TIMELINE_OPTIONS: readonly string[] = [
  'As soon as possible',
  'Within 1 to 2 months',
  'Flexible, no fixed rush',
];

export interface Stage4PricingProfile {
  currency: SupportedStage4Currency;
  symbol: string;
  countryCode: string;
  budgetOptions: string[];
  commitmentAmount: number;
  formattedCommitment: string;
  fallbackNgnAmount: number;
  formattedFallbackNgn: string;
  isLocalizedNonNgn: boolean;
  korapaySupported: boolean;
}

const EU_EURO_COUNTRIES = new Set([
  'DE',
  'FR',
  'NL',
  'IE',
  'ES',
  'IT',
  'BE',
  'AT',
  'PT',
  'FI',
  'SE',
  'PL',
  'DK',
  'GR',
  'CZ',
  'RO',
  'HU',
  'SK',
  'HR',
  'BG',
  'LT',
  'LV',
  'EE',
  'LU',
  'MT',
  'CY',
  'SI',
]);

const CURRENCY_SYMBOLS: Record<SupportedStage4Currency, string> = {
  NGN: '₦',
  GBP: '£',
  USD: '$',
  EUR: '€',
  GHS: 'GH₵',
  KES: 'KSh ',
  ZAR: 'R',
};

const NGN_BUDGET_OPTIONS = [
  '₦120,000 – ₦300,000',
  '₦300,000 – ₦550,000',
  '₦550,000 – ₦800,000',
  '₦800,000 – ₦1,200,000',
];

const GBP_BUDGET_OPTIONS = [
  '£65 – £165',
  '£165 – £300',
  '£300 – £440',
  '£440 – £660',
];

const USD_BUDGET_OPTIONS = [
  '$80 – $200',
  '$200 – $360',
  '$360 – $530',
  '$530 – $800',
];

const EUR_BUDGET_OPTIONS = [
  '€75 – €185',
  '€185 – €340',
  '€340 – €500',
  '€500 – €750',
];

const GHS_BUDGET_OPTIONS = [
  'GH₵1,200 – GH₵3,000',
  'GH₵3,000 – GH₵5,500',
  'GH₵5,500 – GH₵8,000',
  'GH₵8,000 – GH₵12,000',
];

const KES_BUDGET_OPTIONS = [
  'KSh 10,000 – KSh 25,000',
  'KSh 25,000 – KSh 45,000',
  'KSh 45,000 – KSh 66,000',
  'KSh 66,000 – KSh 100,000',
];

const ZAR_BUDGET_OPTIONS = [
  'R1,500 – R3,700',
  'R3,700 – R6,800',
  'R6,800 – R9,900',
  'R9,900 – R14,800',
];

export function formatMoney(amount: number, currency: string): string {
  const code = (currency || 'NGN').trim().toUpperCase() as SupportedStage4Currency;
  const symbol = CURRENCY_SYMBOLS[code] ?? `${code} `;
  const safeAmount = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `${symbol}${safeAmount.toLocaleString('en-US')}`;
}

export function resolveCurrencyForCountry(visitorCountry?: string | null): {
  countryCode: string;
  currency: SupportedStage4Currency;
} {
  const countryCode =
    (visitorCountry || 'NG')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .slice(0, 2) || 'NG';

  if (countryCode === 'NG') return { countryCode, currency: 'NGN' };
  if (countryCode === 'GB') return { countryCode, currency: 'GBP' };
  if (countryCode === 'GH') return { countryCode, currency: 'GHS' };
  if (countryCode === 'KE') return { countryCode, currency: 'KES' };
  if (countryCode === 'ZA') return { countryCode, currency: 'ZAR' };
  if (EU_EURO_COUNTRIES.has(countryCode)) return { countryCode, currency: 'EUR' };
  return { countryCode, currency: 'USD' };
}

export function getLocalizedStage4Pricing(
  visitorCountry?: string | null,
  commitmentAmountNgn = 5000
): Stage4PricingProfile {
  const fallbackNgnAmount =
    Number.isFinite(commitmentAmountNgn) && commitmentAmountNgn > 0
      ? Math.round(commitmentAmountNgn)
      : 5000;
  const { countryCode, currency } = resolveCurrencyForCountry(visitorCountry);
  const formattedFallbackNgn = formatMoney(fallbackNgnAmount, 'NGN');

  let budgetOptions = NGN_BUDGET_OPTIONS;
  let commitmentAmount = fallbackNgnAmount;

  switch (currency) {
    case 'GBP':
      budgetOptions = GBP_BUDGET_OPTIONS;
      commitmentAmount =
        fallbackNgnAmount === 5000 ? 3 : Math.max(3, Math.round(fallbackNgnAmount / 1600));
      break;
    case 'USD':
      budgetOptions = USD_BUDGET_OPTIONS;
      commitmentAmount =
        fallbackNgnAmount === 5000 ? 4 : Math.max(4, Math.round(fallbackNgnAmount / 1300));
      break;
    case 'EUR':
      budgetOptions = EUR_BUDGET_OPTIONS;
      commitmentAmount =
        fallbackNgnAmount === 5000 ? 4 : Math.max(4, Math.round(fallbackNgnAmount / 1350));
      break;
    case 'GHS':
      budgetOptions = GHS_BUDGET_OPTIONS;
      commitmentAmount =
        fallbackNgnAmount === 5000 ? 50 : Math.max(10, Math.round(fallbackNgnAmount / 100));
      break;
    case 'KES':
      budgetOptions = KES_BUDGET_OPTIONS;
      commitmentAmount =
        fallbackNgnAmount === 5000 ? 450 : Math.max(50, Math.round(fallbackNgnAmount / 11));
      break;
    case 'ZAR':
      budgetOptions = ZAR_BUDGET_OPTIONS;
      commitmentAmount =
        fallbackNgnAmount === 5000 ? 65 : Math.max(15, Math.round(fallbackNgnAmount / 75));
      break;
    case 'NGN':
    default:
      budgetOptions = NGN_BUDGET_OPTIONS;
      commitmentAmount = fallbackNgnAmount;
      break;
  }

  return {
    currency,
    symbol: CURRENCY_SYMBOLS[currency],
    countryCode,
    budgetOptions,
    commitmentAmount,
    formattedCommitment: formatMoney(commitmentAmount, currency),
    fallbackNgnAmount,
    formattedFallbackNgn,
    isLocalizedNonNgn: currency !== 'NGN',
    korapaySupported: true,
  };
}
