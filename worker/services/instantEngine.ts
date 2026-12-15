import type {
  BlueprintArchetype,
  BlueprintArchitecture,
  BlueprintPaletteId,
  BlueprintPillar,
  BlueprintSystemCard,
  BlueprintTile,
  ExtractedSpec,
  PreviewBlueprint,
  PreviewBlueprintView,
  ProjectType,
  ScopingMessageRow,
} from '../types';

export type InstantDomainId =
  | 'cbt_school'
  | 'food_restaurant'
  | 'ecommerce_market'
  | 'real_estate'
  | 'clinic_health'
  | 'logistics_dispatch'
  | 'lending_fintech'
  | 'church_community'
  | 'payroll_inventory'
  | 'events_travel'
  | 'beauty_services'
  | 'consulting_corporate'
  | 'universal_custom';

export type DevicePref = 'unknown' | 'phones_only' | 'laptops_only' | 'phones_and_laptops';
export type PaymentPref =
  | 'unknown'
  | 'online_paystack'
  | 'bank_transfer'
  | 'both_payments'
  | 'pins_and_online'
  | 'pins_only'
  | 'no_payment';

export interface ClientSignals {
  domain: InstantDomainId;
  city: string;
  brandName: string;
  userDeclinedName: boolean;
  invalidNameAttempt: boolean;
  isUltraVague: boolean;
  devicePref: DevicePref;
  paymentPref: PaymentPref;
  coreIdea: string;
  detectedFeatures: string[];
}

export interface InstantScopingResult {
  reply: string;
  replies: string[];
  suggestedReplies: string[];
  readinessPercent: number;
  isReadyForPreview: boolean;
  extractedSpec: ExtractedSpec;
  usedFallback: boolean;
}

const OPENING_PRESETS = new Set([
  'i want to build a mobile app',
  'i want to build a website',
  'i want both (website + mobile app)',
]);

const NIGERIAN_CITIES: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bport\s*harcourt\b|\bphc\b/i, label: 'Port Harcourt' },
  { pattern: /\bvictoria\s+island\b|\bv\.?i\.?\b(?=\s|$|,|\.)/i, label: 'Victoria Island' },
  { pattern: /\blagos\b|\blekki\b|\bikeja\b|\bsurulere\b|\byaba\b|\bikoyi\b|\bajah\b|\bikorodu\b/i, label: 'Lagos' },
  { pattern: /\babuja\b|\bwuse\b|\bgarki\b|\bmaitama\b|\bgwarinpa\b|\blugbe\b|\bjabi\b|\bfct\b/i, label: 'Abuja' },
  { pattern: /\bawka\b/i, label: 'Awka' },
  { pattern: /\bonitsha\b/i, label: 'Onitsha' },
  { pattern: /\bnnewi\b/i, label: 'Nnewi' },
  { pattern: /\banambra\b/i, label: 'Anambra' },
  { pattern: /\benugu\b/i, label: 'Enugu' },
  { pattern: /\bibadan\b|\boyo\b/i, label: 'Ibadan' },
  { pattern: /\bkano\b/i, label: 'Kano' },
  { pattern: /\basaba\b|\bdelta\b/i, label: 'Asaba' },
  { pattern: /\bowerri\b|\bimo\b/i, label: 'Owerri' },
  { pattern: /\bbenin\b|\bedo\b/i, label: 'Benin City' },
  { pattern: /\bcalabar\b|\bcross\s+river\b/i, label: 'Calabar' },
  { pattern: /\buyo\b|\bakwa\s+ibom\b/i, label: 'Uyo' },
  { pattern: /\bwarri\b/i, label: 'Warri' },
  { pattern: /\bkaduna\b/i, label: 'Kaduna' },
  { pattern: /\babeokuta\b|\bogun\b/i, label: 'Abeokuta' },
  { pattern: /\bakure\b|\bondo\b/i, label: 'Akure' },
  { pattern: /\bilorin\b|\bkwara\b/i, label: 'Ilorin' },
  { pattern: /\bjos\b|\bplateau\b/i, label: 'Jos' },
  { pattern: /\baba\b|\babia\b/i, label: 'Aba' },
  { pattern: /\bumuahia\b/i, label: 'Umuahia' },
  { pattern: /\bmakurdi\b|\bbenue\b/i, label: 'Benue' },
  { pattern: /\brivers\b/i, label: 'Rivers' },
  { pattern: /\bosogbo\b|\bosun\b/i, label: 'Osun' },
  { pattern: /\bado[\s-]?ekiti\b|\bekiti\b/i, label: 'Ekiti' },
  { pattern: /\babakaliki\b|\bebonyi\b/i, label: 'Ebonyi' },
  { pattern: /\byenagoa\b|\bbayelsa\b/i, label: 'Bayelsa' },
  { pattern: /\blokoja\b|\bkogi\b/i, label: 'Kogi' },
  { pattern: /\blafia\b|\bnasarawa\b/i, label: 'Nasarawa' },
];

interface DomainRule {
  id: InstantDomainId;
  strong: RegExp[];
  medium: RegExp[];
}

const DOMAIN_RULES: DomainRule[] = [
  {
    id: 'lending_fintech',
    strong: [
      /\bloan\s+(app|website|system|portal|company|business|for)\b/i,
      /\bloans?\b/i,
      /\bmicrofinance\b/i,
      /\blender\b|\blending\b/i,
      /\bajo\b|\besusu\b|\bthrift\b/i,
      /\bcooperative\b/i,
      /\brepayment\b/i,
      /\bguarantor\b/i,
      /\bsavings\s+(app|group|wallet|platform)/i,
    ],
    medium: [/\bcredit\b/i, /\bborrow/i, /\bwallet\b/i, /\bfintech\b/i, /\binterest\b/i, /\bcontribution\b/i, /\binvestment\b/i],
  },
  {
    id: 'cbt_school',
    strong: [
      /\bcbt\b/i,
      /\bwaec\b/i,
      /\bneco\b/i,
      /\bjamb\b/i,
      /\butme\b/i,
      /\bpast\s+question/i,
      /\bscratch\s+pin/i,
      /\bresult\s+checker/i,
      /\bschool\s+(portal|app|website|system|exam|management)/i,
      /\bsecondary\s+school\b/i,
      /\bprimary\s+school\b/i,
    ],
    medium: [/\bschool\b/i, /\bexam/i, /\bstudent/i, /\bteacher/i, /\bacademy\b/i, /\bclassroom\b/i, /\bgrade/i],
  },
  {
    id: 'food_restaurant',
    strong: [
      /\brestaurant\b/i,
      /\bfood\s+(order|delivery|app|store|website|business)/i,
      /\bjollof\b/i,
      /\bpepper\s*soup\b/i,
      /\bcatering\b/i,
      /\bshawarma\b/i,
      /\beatery\b/i,
      /\bbuka\b/i,
      /\bbakery\b/i,
      /\bkitchen\b/i,
      /\bmeal\s+(order|delivery|prep)/i,
      /\bgrocer/i,
    ],
    medium: [/\bfood\b/i, /\bmeals?\b/i, /\bmenu\b/i, /\bsoup\b/i, /\bcakes?\b/i, /\bpizza\b/i, /\bdrinks?\b/i, /\bchef\b/i, /\bsnacks?\b/i],
  },
  {
    id: 'ecommerce_market',
    strong: [
      /\bonline\s+(?:store|shop|market)\s+selling\b/i,
      /\bmarketplace\b/i,
      /\be-?commerce\b/i,
      /\bonline\s+(store|shop|market)\b/i,
      /\bbuy\s+and\s+sell\b/i,
      /\bclassifieds?\b/i,
      /\bmulti[\s-]?vendor\b|\bvendors?\b/i,
      /\bboutique\b/i,
      /\bcar\s+(sales?|dealer)/i,
      /\btokunbo\s+cars?\b/i,
      /\bphone\s+(store|shop|sales)/i,
      /\bspare\s+parts?\b/i,
      /\b(?:nurse\s+)?scrubs\b|\blab\s+coats?\b|\bhospital\s+uniforms?\b/i,
      /\bselling\s+[a-z0-9\s,&]{2,36}(?:clothes|shoes|bags|wigs|phones|cars|uniforms|coats|scrubs|items|products|goods)\b/i,
    ],
    medium: [
      /\bshop\b/i,
      /\bstore\b/i,
      /\bsell(ing)?\b/i,
      /\bproducts?\b/i,
      /\bfashion\b/i,
      /\bclothes?\b/i,
      /\bsneakers?\b|\bshoes?\b/i,
      /\bwigs?\b/i,
      /\bgadgets?\b|\belectronics?\b/i,
      /\bperfume\b|\bcosmetics?\b|\bjewelry\b/i,
      /\bcart\b/i,
      /\bwholesale\b/i,
      /\buniforms?\b/i,
    ],
  },
  {
    id: 'real_estate',
    strong: [
      /\breal\s+estate\b/i,
      /\bshortlet/i,
      /\bpropert(y|ies)\b/i,
      /\bhouse\s+(rent|agent|listing|sale)/i,
      /\bapartment/i,
      /\bduplex\b/i,
      /\bhotel\b/i,
      /\blodge\b/i,
      /\bhostel\b/i,
      /\bland\s+(sale|listing|estate)/i,
    ],
    medium: [/\bestate\b/i, /\brent(al|ing)?\b/i, /\brooms?\b/i, /\baccommodation\b/i, /\btenant/i, /\blandlord\b/i, /\blease\b/i, /\binspection\b/i],
  },
  {
    id: 'clinic_health',
    strong: [
      /\bhospital\s*(?:website|app|portal|booking|system)?\b/i,
      /\bclinic\b/i,
      /\bpharmacy\b/i,
      /\bdiagnostic\b/i,
      /\blab\s+(test|booking|result)/i,
      /\bdental\b|\bdentist\b/i,
      /\bmedical\s+(center|centre|portal|app|booking)/i,
      /\bpatient\s+(portal|booking|record)/i,
      /\btelemedicine\b/i,
    ],
    medium: [/\bdoctor/i, /\bpatient/i, /\bhealth\b/i, /\bmedical\b/i, /\bnurse\b/i, /\bprescription\b/i, /\bdrugs?\b/i, /\bcheckup\b/i, /\btherapy\b/i],
  },
  {
    id: 'logistics_dispatch',
    strong: [
      /\bdispatch\s+(rider|app|service|bike|logistics)/i,
      /\blogistics\b/i,
      /\bcourier\b/i,
      /\bparcel\b/i,
      /\bwaybill\b/i,
      /\bhaulage\b/i,
      /\bride[\s-]?hailing\b/i,
      /\bbus\s+ticket/i,
      /\bpackage\s+(delivery|pickup|tracking)/i,
      /\bdelivery\s+(rider|app|tracking|company)/i,
    ],
    medium: [/\brider/i, /\bdispatch\b/i, /\bfleet\b/i, /\bcargo\b/i, /\bpickup\b/i, /\btruck\b/i, /\btransport\b/i, /\btaxi\b/i, /\bdriver/i],
  },
  {
    id: 'church_community',
    strong: [
      /\bchurch\b/i,
      /\bministry\b/i,
      /\bfellowship\b/i,
      /\btithe/i,
      /\bsermon/i,
      /\bparish\b/i,
      /\bmosque\b/i,
      /\bngo\b/i,
      /\bfoundation\b/i,
      /\balumni\b/i,
      /\bassociation\b/i,
    ],
    medium: [/\bpastor\b/i, /\boffering\b/i, /\bmembers?(hip)?\b/i, /\bcommunity\b/i, /\bdonation/i, /\bcharity\b/i, /\bunion\b/i, /\bclub\b/i],
  },
  {
    id: 'payroll_inventory',
    strong: [
      /\bpayroll\b/i,
      /\bpaye\b/i,
      /\bpayslip/i,
      /\binventory\b/i,
      /\bpoint\s+of\s+sale\b|\bpos\s+(system|app|software)/i,
      /\bsupermarket\b/i,
      /\bwarehouse\b/i,
      /\bbookkeeping\b|\baccounting\b/i,
      /\bfuel\s+station\b|\bpetrol\s+station\b|\bfilling\s+station\b|\bpump\s+meter\b/i,
      /\bstaff\s+(attendance|salary|management)/i,
      /\bfarm\s+egg\b|\bfeed\s+expense\b/i,
    ],
    medium: [/\bsalary\b|\bsalaries\b/i, /\bpension\b/i, /\bstock\b/i, /\binvoice/i, /\bexpense/i, /\bhr\b/i, /\bemployee/i, /\bbranch\b/i],
  },
  {
    id: 'events_travel',
    strong: [
      /\bevent\s+(ticket|booking|app|website|management)/i,
      /\bticket(s|ing)?\b/i,
      /\btravel\s+(agency|booking|portal|app)/i,
      /\bvisa\s+(application|agency|processing)/i,
      /\bconcert\b|\bconference\b/i,
      /\bhall\s+booking\b|\bevent\s+center\b|\bevent\s+centre\b/i,
      /\bcinema\b/i,
      /\bviewing\s+cent(?:er|re)\b/i,
      /\bleague\s+table\b/i,
      /\bseat\s+(?:reservation|booking)\b/i,
    ],
    medium: [/\bevents?\b/i, /\bwedding\b/i, /\bflight\b/i, /\btours?\b/i, /\bparty\b/i, /\bfootball\b/i, /\bmatch\b/i],
  },
  {
    id: 'beauty_services',
    strong: [
      /\bsalon\b/i,
      /\bbarbing\b|\bbarber\b/i,
      /\bspa\b/i,
      /\bmakeup\b/i,
      /\blaundry\b|\bdry\s*clean/i,
      /\bcar\s*wash\b/i,
      /\btailor\b|\bsewing\b|\bmeasurement/i,
      /\bgym\b|\bfitness\b/i,
      /\bcleaning\s+(service|company|app)/i,
      /\bartisan/i,
      /\bmechanic\b|\bplumber\b|\belectrician\b/i,
    ],
    medium: [/\bhair\b/i, /\bnails?\b/i, /\bskincare\b/i, /\brepair/i, /\bphotography\b|\bphotographer\b/i, /\bstudio\b/i, /\bhome\s+service/i],
  },
  {
    id: 'consulting_corporate',
    strong: [
      /\bconsult(ing|ant|ation)\b/i,
      /\blaw\s+firm\b|\blawyer\b|\blegal\b/i,
      /\bagency\b/i,
      /\bcoaching\b|\btraining\b|\bonline\s+course/i,
      /\bportfolio\b/i,
      /\bcompany\s+website\b|\bcorporate\s+website\b/i,
      /\bappointment\s+booking\b/i,
      /\bsolar\s+(?:panel|installer|quote)/i,
    ],
    medium: [/\bbooking\b/i, /\bclients?\b/i, /\bservices?\b/i, /\bquote\b/i, /\bappointment/i, /\btutor\b/i, /\barchitect\b/i],
  },
];

const NON_NAME_PHRASES = new Set([
  'phones only',
  'phone only',
  'mobile only',
  'laptops only',
  'phones & laptops',
  'phones and laptops',
  'laptops and phones',
  'both',
  'all devices',
  'all of them',
  'pay online',
  'online payment',
  'online',
  'offline',
  'manual',
  'bank transfer',
  'transfer',
  'paystack',
  'no payment needed',
  'no payment',
  'free',
  'online + scratch pins',
  'scratch pins only',
  'scratch pins',
  'pins only',
  'customers',
  'staff',
  'admin',
  'yes',
  'no',
  'ok',
  'okay',
  'sure',
  'next',
  'continue',
  'proceed',
  'skip',
  'none',
  'nil',
  'n/a',
  'na',
  'idk',
  'later',
  'not yet',
  'no name',
  'no name yet',
  'anything',
  'you pick',
  'you choose',
  'you decide',
  'suggest one',
  'hello',
  'hi',
]);

const LOWERCASE_SMALL_WORDS = new Set([
  'of',
  'by',
  'in',
  'at',
  'to',
  'on',
  'or',
  'as',
  'an',
  'my',
  'we',
  'it',
  'is',
  'do',
  'go',
  'up',
  'no',
  'for',
  'and',
  'the',
]);

const KNOWN_ACRONYMS = new Set(['cbt', 'hr', 'ng', 'uk', 'us', 'ai', 'tv', 'ph', 'vi', 'id', 'pr', 'pos', 'ngo', 'vip']);

function isDecliningName(text: string): boolean {
  const lower = text.trim().toLowerCase();
  if (!lower) return false;
  return (
    lower.includes("don't have a name") ||
    lower.includes('dont have a name') ||
    lower.includes('do not have a name') ||
    lower.includes('never get name') ||
    lower.includes('no get name') ||
    lower.includes('no name') ||
    lower.includes('no brand') ||
    lower.includes('no idea') ||
    lower.includes('sample name') ||
    lower.includes('suggest a name') ||
    lower.includes('suggest one') ||
    lower.includes('give it a name') ||
    lower.includes('pick a name') ||
    lower.includes('pick one') ||
    lower.includes('pick any') ||
    lower.includes('choose a name') ||
    lower.includes('choose one') ||
    lower.includes('choose any') ||
    lower.includes('you decide') ||
    lower.includes('you pick') ||
    lower.includes('you choose') ||
    lower.includes('decide for me') ||
    lower.includes('pick for me') ||
    lower.includes('not decided') ||
    lower.includes('not yet decided') ||
    lower.includes("haven't decided") ||
    lower.includes('havent decided') ||
    lower.includes('not sure') ||
    lower.includes("don't know") ||
    lower.includes('dont know') ||
    lower.includes('undecided') ||
    lower.includes('wait let me') ||
    lower.includes('let me ask') ||
    lower.includes('let me confirm') ||
    lower.includes('let me think') ||
    lower.includes('none yet') ||
    lower.includes('nothing yet') ||
    lower === 'not yet' ||
    lower === 'pending' ||
    lower === 'tbd' ||
    lower === 'later' ||
    lower === 'skip' ||
    lower === 'none' ||
    lower === 'anything'
  );
}

function toCleanTitleCase(raw: string): string {
  const trimmed = raw.replace(/^["'`\s]+|["'`.,!?;:\s]+$/g, '').replace(/\s+/g, ' ');
  if (!trimmed) return '';
  if (/[A-Z]/.test(trimmed)) return trimmed;
  return trimmed
    .split(' ')
    .map((w, idx) => {
      const lw = w.toLowerCase();
      if (KNOWN_ACRONYMS.has(lw)) return w.toUpperCase();
      if (idx > 0 && LOWERCASE_SMALL_WORDS.has(lw)) return lw;
      return w[0].toUpperCase() + w.slice(1);
    })
    .join(' ');
}

function isLikelyBrandNameCandidate(raw: string): boolean {
  const cleaned = raw.replace(/^["'`\s]+|["'`.,!?;:\s]+$/g, '').replace(/\s+/g, ' ');
  if (cleaned.length < 2 || cleaned.length > 46) return false;
  const lower = cleaned.toLowerCase();
  if (NON_NAME_PHRASES.has(lower)) return false;
  if (isDecliningName(lower)) return false;
  if (OPENING_PRESETS.has(lower)) return false;
  if (
    /^(?:a|an|the|for|to|in|selling|buying|helping|building|making|providing|offering|running|dealing|i want|we want|i need|we need|a website|an app|mobile app|for my|to help|people can|users can|customers can|wait|hold on|give me)\b/i.test(
      lower
    )
  ) {
    return false;
  }
  const words = cleaned.split(/\s+/);
  if (words.length > 5) return false;
  if (/^\d+$/.test(cleaned)) return false;
  return true;
}

function trimTrailingClauseFromName(raw: string): string {
  // Split at clause boundaries, but keep short brand phrases like "Fit for Life Gym"
  const cityNamesPattern =
    /\b(?:in|at|around|across|for)\s+(?:lagos|abuja|awka|onitsha|enugu|ibadan|kano|asaba|owerri|benin|calabar|uyo|warri|kaduna|port\s*harcourt|lekki|ikeja|aba|benue|rivers|nigeria)\b/i;

  const trimmed = raw
    .replace(/^(?:called|named|titled)\s+/i, '')
    .split(cityNamesPattern)[0]
    .split(
      /\b(?:where|that|which|with|so\s+that|because|to\s+(?:help|allow|sell|book|manage|track)|for\s+(?:my|our|the|people|users|customers|students|patients|parents|businesses|clients|members|riders|buyers|sellers|doctors|teachers)|and\s+(?:i|we|it|they|people|users|customers))\b|[,.;!?]/i
    )[0]
    .trim();

  return trimmed;
}

function extractInlineBrandName(text: string): string {
  // Priority 1: Explicit naming triggers ("called X", "named X", "name is X", "brand is X")
  const explicitPatterns = [
    /\b(?:called|named|titled)\s+["']?([A-Za-z0-9][A-Za-z0-9&'.\- ]{1,44})/i,
    /\b(?:name|brand)\s+is\s+(?:called\s+|named\s+)?["']?([A-Za-z0-9][A-Za-z0-9&'.\- ]{1,44})/i,
    /\bfor\s+(?:my\s+(?:business|company|shop|store|clinic|school|church|brand)\s+)?["']([A-Za-z0-9][A-Za-z0-9&'.\- ]{1,42})["']/i,
  ];

  for (const pat of explicitPatterns) {
    const match = text.match(pat);
    if (match?.[1]) {
      const candidate = trimTrailingClauseFromName(match[1]);
      if (isLikelyBrandNameCandidate(candidate)) {
        return toCleanTitleCase(candidate);
      }
    }
  }

  // Priority 2: "my business/company/app is X" ONLY when X is a proper name, not a description
  const indirectMatch = text.match(
    /\b(?:business|company|app|site)\s+is\s+(?:called\s+|named\s+)?["']?([A-Za-z0-9][A-Za-z0-9&'.\- ]{1,38})/i
  );
  if (indirectMatch?.[1]) {
    const candidate = trimTrailingClauseFromName(indirectMatch[1]);
    if (isLikelyBrandNameCandidate(candidate)) {
      return toCleanTitleCase(candidate);
    }
  }

  return '';
}

export function detectDomain(fullText: string): InstantDomainId {
  let bestId: InstantDomainId = 'universal_custom';
  let bestScore = 0;

  const hasLoanIntent = /\bloan|lender|lending|borrow|microfinance|ajo|esusu|credit\b/i.test(fullText);
  const hasRetailStoreIntent =
    /\bonline\s+(?:store|shop)\b|\be-?commerce\b|\bmarketplace\b|\bselling\b|\bbuy\s+and\s+sell\b|\bstore\s+for\b/i.test(
      fullText
    );

  for (const rule of DOMAIN_RULES) {
    let score = 0;
    for (const r of rule.strong) {
      if (r.test(fullText)) score += 3;
    }
    for (const r of rule.medium) {
      if (r.test(fullText)) score += 1;
    }

    // Prevent cross-domain traps:
    // 1. "Loan app for parents to pay school fees" -> boost lending_fintech, suppress incidental cbt_school score
    if (rule.id === 'cbt_school' && hasLoanIntent && !/\bcbt|waec|neco|jamb|utme|past\s+question|exam/i.test(fullText)) {
      score = Math.max(0, score - 4);
    }
    // 2. "Online store selling doctor lab coats & nurse scrubs" -> suppress incidental clinic_health score
    if (
      rule.id === 'clinic_health' &&
      hasRetailStoreIntent &&
      !/\bappointment|book\s+doctor|patient|checkup|clinic\s+booking|lab\s+test\b/i.test(fullText)
    ) {
      score = Math.max(0, score - 5);
    }

    if (score > bestScore) {
      bestScore = score;
      bestId = rule.id;
    }
  }

  return bestScore >= 2 ? bestId : 'universal_custom';
}

function extractNigerianCity(fullText: string): string {
  for (const item of NIGERIAN_CITIES) {
    if (item.pattern.test(fullText)) return item.label;
  }
  return '';
}

function extractDevicePreference(messages: Array<{ role: string; content: string }>): DevicePref {
  let pref: DevicePref = 'unknown';
  for (let i = 0; i < messages.length; i += 1) {
    const m = messages[i];
    if (m.role !== 'user') continue;
    const lower = m.content.trim().toLowerCase();
    if (OPENING_PRESETS.has(lower)) continue;
    const prevAssistant =
      i > 0 && messages[i - 1].role === 'assistant' ? messages[i - 1].content.toLowerCase() : '';
    const isDeviceAnswer = /phone|laptop|device|tablet|computer/i.test(prevAssistant);

    const hasPhone = /\bphones?\b|\bmobile\b|\bandroid\b|\biphone\b|\bsmartphone/i.test(lower);
    const hasLaptop = /\blaptops?\b|\bdesktops?\b|\bcomputers?\b|\bpcs?\b|\blab\s+pc/i.test(lower);
    const hasBothWords = /\ball\s+devices\b|\ball\s+of\s+them\b|\bany\s+device\b/i.test(lower);

    if ((hasPhone && hasLaptop) || hasBothWords || (isDeviceAnswer && /\bboth\b/i.test(lower))) {
      pref = 'phones_and_laptops';
    } else if (
      /\bphones?\s+only\b|\bmobile\s+only\b|\bjust\s+phones?\b/i.test(lower) ||
      (isDeviceAnswer && hasPhone && !hasLaptop)
    ) {
      pref = 'phones_only';
    } else if (
      /\blaptops?\s+only\b|\bdesktop\s+only\b|\bcomputers?\s+only\b/i.test(lower) ||
      (isDeviceAnswer && hasLaptop && !hasPhone)
    ) {
      pref = 'laptops_only';
    }
  }
  return pref;
}

function extractPaymentPreference(messages: Array<{ role: string; content: string }>): PaymentPref {
  let pref: PaymentPref = 'unknown';
  for (let i = 0; i < messages.length; i += 1) {
    const m = messages[i];
    if (m.role !== 'user') continue;
    const lower = m.content.trim().toLowerCase();
    if (OPENING_PRESETS.has(lower)) continue;
    const prevAssistant =
      i > 0 && messages[i - 1].role === 'assistant' ? messages[i - 1].content.toLowerCase() : '';
    const isPaymentAnswer = /pay|transfer|pin|unlock|charge|fee|money/i.test(prevAssistant);
    const isCbtPinQuestion = /scratch\s+pin/i.test(prevAssistant);

    const negatesOnline =
      /\bno\s+(?:paystack|online\s+pay(?:ment)?|card\s+pay(?:ment)?)\b|\bwithout\s+(?:paystack|online\s+pay(?:ment)?|card)\b|\bnot\s+(?:paystack|online|card)\b|\bdon'?t\s+want\s+(?:paystack|online\s+pay(?:ment)?)\b/i.test(
        lower
      );

    // Avoid false triggers on "map pin", "location pin", "customer OTP PIN"
    const mentionsScratchPin =
      /\bscratch\s*(?:card|pin)s?\b|\bactivation\s+pins?\b|\baccess\s+pins?\b|\bpins?\s+only\b|\bvoucher\s+code/i.test(
        lower
      ) || (isCbtPinQuestion && /\bpin(s)?\b/i.test(lower));

    const mentionsOnline =
      !negatesOnline &&
      /paystack|flutterwave|korapay|monnify|opay|remita|pay\s+online|online\s+pay|card\s+pay|debit\s+card|online\s*\+/i.test(
        lower
      );

    const mentionsTransfer =
      /bank\s+transfer|\btransfer\b|receipt\s+proof|manual\s+pay|cash\s+on\s+delivery|pay\s+on\s+delivery/i.test(
        lower
      );

    const mentionsNoPay =
      (!mentionsTransfer &&
        !mentionsScratchPin &&
        /no\s+payment|no\s+pay\b|without\s+payment|not\s+charging|no\s+money|don'?t\s+need\s+payment|will\s+not\s+pay\s+inside|won'?t\s+pay\s+inside|no\s+online\s+pay(?:ment)?\s+at\s+all|completely\s+free|\bfree\s+(?:to\s+use|app|site|only)\b/i.test(
          lower
        )) ||
      (isPaymentAnswer && /^(no|none|free|nothing)$/i.test(lower));

    if (mentionsNoPay) {
      pref = 'no_payment';
    } else if (mentionsScratchPin && (mentionsOnline || mentionsTransfer || /\bboth\b/i.test(lower))) {
      pref = 'pins_and_online';
    } else if (mentionsScratchPin) {
      pref = 'pins_only';
    } else if (mentionsOnline && mentionsTransfer) {
      pref = 'both_payments';
    } else if (isPaymentAnswer && /\bboth\b/i.test(lower)) {
      pref = 'both_payments';
    } else if (mentionsOnline) {
      pref = 'online_paystack';
    } else if (mentionsTransfer) {
      pref = 'bank_transfer';
    }
  }
  return pref;
}

function extractFeatureKeywords(fullText: string): string[] {
  const hits: string[] = [];
  const checks: Array<[RegExp, string]> = [
    [/\bwhatsapp\b/i, 'WhatsApp Alerts'],
    [/\boffline\b/i, 'Offline Support'],
    [/\breceipt/i, 'Instant Receipts'],
    [/\bbook(ing)?\b|\bappointment/i, 'Online Booking'],
    [/\bdeliver(y|ies)\b|\bdispatch\b/i, 'Delivery Tracking'],
    [/\btrack(ing)?\b|\bgps\b|\bmap\b/i, 'Live Status Tracking'],
    [/\binventory\b|\bstock\b/i, 'Stock Tracking'],
    [/\bpdf\b|\bexport\b|\bexcel\b/i, 'PDF & Excel Export'],
    [/\bvendor|\bseller/i, 'Vendor Accounts'],
    [/\bstaff\b|\brole|\bpermission/i, 'Staff Role Controls'],
    [/\bchat\b|\bmessag/i, 'In-App Messaging'],
    [/\bwallet\b|\bsavings\b/i, 'Digital Wallet'],
  ];
  for (const [pat, label] of checks) {
    if (pat.test(fullText) && !hits.includes(label)) {
      hits.push(label);
    }
  }
  return hits.slice(0, 4);
}

const DOMAIN_WORKING_NAMES: Record<InstantDomainId, string> = {
  cbt_school: 'Crestview CBT',
  food_restaurant: 'FreshPot Kitchen',
  ecommerce_market: 'PrimeMart Hub',
  real_estate: 'Haven Properties',
  clinic_health: 'MediCare Desk',
  logistics_dispatch: 'SwiftDrop Logistics',
  lending_fintech: 'TrustLine Credit',
  church_community: 'GraceHub Connect',
  payroll_inventory: 'LedgerPro Desk',
  events_travel: 'PulsePass Events',
  beauty_services: 'GlowBook Studio',
  consulting_corporate: 'Clarity Consult',
  universal_custom: 'Verve Platform',
};

const WORKING_NAME_STOP_WORDS = new Set([
  'want', 'build', 'need', 'make', 'create', 'website', 'mobile', 'application', 'app', 'platform',
  'system', 'portal', 'software', 'online', 'custom', 'people', 'users', 'customers', 'clients',
  'business', 'company', 'project', 'nigeria', 'nigerian', 'where', 'that', 'with', 'from', 'their',
  'they', 'them', 'this', 'have', 'will', 'should', 'help', 'allow', 'manage', 'track', 'simple',
  'good', 'best', 'fast', 'like', 'called', 'named', 'phones', 'laptops', 'both', 'only', 'also',
  'into', 'about', 'around', 'using', 'used', 'there', 'here', 'just', 'very', 'more', 'some',
  'rent', 'sell', 'share', 'hire', 'send', 'book', 'order', 'find', 'check', 'save', 'collect',
  'watch', 'play', 'post', 'upload', 'start', 'open', 'view', 'give', 'take', 'keep', 'bring',
  'come', 'work', 'please', 'need', 'local', 'daily', 'easy', 'quick', 'free',
]);

function deriveWorkingName(domain: InstantDomainId, coreIdea: string, projectType: ProjectType): string {
  if (domain !== 'universal_custom') {
    return DOMAIN_WORKING_NAMES[domain];
  }
  const words = coreIdea
    .replace(/[^a-zA-Z\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 4 && !WORKING_NAME_STOP_WORDS.has(w.toLowerCase()));

  if (words.length > 0) {
    const keyword = words[0][0].toUpperCase() + words[0].slice(1).toLowerCase();
    const suffix = projectType === 'mobile_app' ? 'App' : 'Hub';
    return `${keyword} ${suffix}`;
  }
  return DOMAIN_WORKING_NAMES.universal_custom;
}

function isUltraVagueIdea(text: string, domain: InstantDomainId): boolean {
  if (domain !== 'universal_custom') return false;
  const cleaned = text.replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
  const meaningful = cleaned
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !WORKING_NAME_STOP_WORDS.has(w.toLowerCase()));
  return meaningful.length === 0;
}

export function extractClientSignals(
  history: Array<{ role: string; content: string }>,
  latestMessage: string,
  prevSpec: ExtractedSpec,
  projectType: ProjectType
): ClientSignals {
  const allMessages = latestMessage
    ? [...history, { role: 'user', content: latestMessage }]
    : [...history];

  const userMessages = allMessages
    .filter((m) => m.role === 'user' && !OPENING_PRESETS.has(m.content.trim().toLowerCase()))
    .map((m) => m.content.trim())
    .filter(Boolean);

  const coreIdea = userMessages[0] || prevSpec.coreSummary || '';
  const combinedText = [
    ...userMessages,
    prevSpec.businessName,
    prevSpec.industry,
    prevSpec.coreSummary,
    prevSpec.keyModules.join(' '),
  ]
    .filter(Boolean)
    .join(' ');

  const domain = detectDomain(combinedText);
  const city = extractNigerianCity(combinedText);
  const devicePref = extractDevicePreference(allMessages);
  const paymentPref = extractPaymentPreference(allMessages);
  const detectedFeatures = extractFeatureKeywords(combinedText);

  let brandName =
    prevSpec.businessName && isLikelyBrandNameCandidate(prevSpec.businessName)
      ? prevSpec.businessName.trim()
      : '';
  let userDeclinedName = false;
  let invalidNameAttempt = false;

  // 1. Check inline explicit naming across any user message (e.g. "called NaijaPot Kitchen")
  if (!brandName) {
    for (const msg of userMessages) {
      const inline = extractInlineBrandName(msg);
      if (inline) {
        brandName = inline;
        break;
      }
    }
  }

  // 1b. Standalone business entity name (e.g. user replied "Chidi Ventures" after a clarifying prompt)
  if (!brandName) {
    for (const msg of userMessages) {
      const cleanedMsg = msg.replace(/^["'`\s]+|["'`.,!?;:\s]+$/g, '').replace(/\s+/g, ' ');
      const words = cleanedMsg.split(/\s+/);
      if (
        words.length >= 2 &&
        words.length <= 4 &&
        isLikelyBrandNameCandidate(cleanedMsg) &&
        /\b(?:ventures|enterprises|limited|ltd|services|solutions|global|group|consult|properties|logistics|pharmacy|academy|schools|kitchen|foods|boutique|stores|motors|autos|studio|hub)\b$/i.test(
          cleanedMsg
        ) &&
        !/\b(?:want|need|sell|buy|book|build|make|track|help|pay|for|where|that|my|our)\b/i.test(
          cleanedMsg
        )
      ) {
        brandName = toCleanTitleCase(cleanedMsg);
        break;
      }
    }
  }

  // 2. Check direct answers to a "What name..." prompt
  for (let i = 0; i < allMessages.length; i += 1) {
    const m = allMessages[i];
    if (m.role !== 'user') continue;
    const prevAssistant =
      i > 0 && allMessages[i - 1].role === 'assistant' ? allMessages[i - 1].content : '';
    const askedForName =
      /\bwhat name\b|\bproject name\b|\bput on this project\b|\bshort project or brand name\b/i.test(
        prevAssistant
      );
    if (!askedForName) continue;

    if (isDecliningName(m.content)) {
      userDeclinedName = true;
      invalidNameAttempt = false;
    } else if (!brandName) {
      const stripped = m.content
        .replace(
          /^(it is|its|it's|call it|let'?s call it|use|name it|my (?:business|brand|project|app|site) is|the name is|just call it)\s+/i,
          ''
        )
        .trim();
      if (isLikelyBrandNameCandidate(stripped)) {
        brandName = toCleanTitleCase(stripped);
        invalidNameAttempt = false;
      } else if (i === allMessages.length - 1) {
        invalidNameAttempt = true;
      }
    }
  }

  if (!brandName && latestMessage && isDecliningName(latestMessage)) {
    userDeclinedName = true;
    invalidNameAttempt = false;
  }

  const isUltraVague = userMessages.length <= 1 && isUltraVagueIdea(coreIdea, domain);
  void projectType;

  return {
    domain,
    city,
    brandName,
    userDeclinedName,
    invalidNameAttempt,
    isUltraVague,
    devicePref,
    paymentPref,
    coreIdea,
    detectedFeatures,
  };
}

interface DomainMeta {
  industryLabel: string;
  turn1Ack: string;
  turn2Tip?: string;
  defaultModules: string[];
  scopeAssurance: string;
}

const DOMAIN_META: Record<InstantDomainId, DomainMeta> = {
  cbt_school: {
    industryLabel: 'School & Offline CBT',
    turn1Ack: 'Got it. Students can take timed WAEC, NECO, UTME, or internal school exams while teachers upload papers.',
    turn2Tip: 'School lab computers can work without internet and send scores straight to the admin PC.',
    defaultModules: ['Offline CBT Exam Runner', 'WAEC, NECO & UTME Bank', 'Teacher Bulk Exam Uploader', 'Admin PC Score Sync'],
    scopeAssurance: 'Full CBT exam engine, teacher uploader, and score sync included.',
  },
  food_restaurant: {
    industryLabel: 'Food Ordering & Delivery',
    turn1Ack: 'Got it. Customers can browse your menu, place meal orders fast, and track delivery while you manage orders.',
    turn2Tip: 'Most food spots let customers pay online or send a bank transfer receipt so nobody drops off.',
    defaultModules: ['Mobile Food Menu & Cart', 'Live Order Approval Desk', 'Live Order Tracking', 'Delivery & WhatsApp Alerts'],
    scopeAssurance: 'Full food menu, order approval desk, and delivery alerts included.',
  },
  ecommerce_market: {
    industryLabel: 'Online Store & Marketplace',
    turn1Ack: 'Got it. Buyers can browse items, filter by category or price, and order or chat directly while you stay in control.',
    turn2Tip: 'You can approve listings or orders before they go live and connect Facebook or Instagram ads easily.',
    defaultModules: ['Storefront & Category Filter', 'Admin Approval Dashboard', 'Direct WhatsApp & Orders', 'Order & Sales Records'],
    scopeAssurance: 'Full storefront, owner approval controls, and sales records included.',
  },
  real_estate: {
    industryLabel: 'Real Estate & Property Listings',
    turn1Ack: 'Got it. Clients can filter verified properties by location and price, and book inspections or rooms directly.',
    turn2Tip: 'Every listing can stay admin-approved so fake agents or outdated properties never show up.',
    defaultModules: ['Verified Property Catalog', 'Location & Price Filter', 'Inspection & Room Booking', 'Admin Listing Control'],
    scopeAssurance: 'Full property listings, booking flow, and admin approval included.',
  },
  clinic_health: {
    industryLabel: 'Clinic & Healthcare Portal',
    turn1Ack: 'Got it. Patients can pick a doctor or lab test, choose a date and time, and get instant booking slips.',
    turn2Tip: 'Automatic WhatsApp reminders help cut down missed appointments and double bookings.',
    defaultModules: ['Doctor & Lab Test Booking', 'Slot & Room Manager', 'WhatsApp Appointment Slips', 'Patient Records Desk'],
    scopeAssurance: 'Full patient booking flow, slot control, and WhatsApp slips included.',
  },
  logistics_dispatch: {
    industryLabel: 'Logistics & Dispatch App',
    turn1Ack: 'Got it. Customers can request pickups, see delivery rates, and track riders live while you assign trips.',
    turn2Tip: 'Riders can confirm drop-offs with a quick OTP or photo proof synced straight to your dashboard.',
    defaultModules: ['Pickup Request & Rates', 'Live Rider Tracking', 'Dispatch Assignment Desk', 'Delivery Proof & Logs'],
    scopeAssurance: 'Full rider booking, live tracking, and dispatch dashboard included.',
  },
  lending_fintech: {
    industryLabel: 'Lending & Cooperative Finance',
    turn1Ack: 'Got it. Users can submit requests or contributions, verify details, and track balances automatically.',
    turn2Tip: 'Loan apps get blocked on Play Store without an FCCPC license, so an installable mobile web app works better.',
    defaultModules: ['Fast Application & KYC', 'Approval & Disbursement Desk', 'Automated Account Ledger', 'WhatsApp Due Reminders'],
    scopeAssurance: 'Full intake, guarantor/admin controls, and permanent ledger included.',
  },
  church_community: {
    industryLabel: 'Church & Community Portal',
    turn1Ack: 'Got it. Members can check updates, join groups or events, and stay connected while leaders manage records.',
    turn2Tip: 'Members can access announcements, sermons, and event sign-ups easily right from their phones.',
    defaultModules: ['Member Hub & Announcements', 'Events & Group Sign-Up', 'Sermons & Media Archive', 'Admin Directory & Alerts'],
    scopeAssurance: 'Full member portal, event sign-up, and admin directory included.',
  },
  payroll_inventory: {
    industryLabel: 'Payroll, Stock & Operations',
    turn1Ack: 'Got it. You can track daily numbers, manage staff or stock cleanly, and export clear reports anytime.',
    turn2Tip: 'Staff can only see what you allow, while every sale, stock change, or payslip stays permanently logged.',
    defaultModules: ['Daily Operations Dashboard', 'Staff & Role Permissions', 'Automated Reports & PDF', 'Permanent Audit Ledger'],
    scopeAssurance: 'Full records engine, staff permissions, and printable reports included.',
  },
  events_travel: {
    industryLabel: 'Events & Ticketing System',
    turn1Ack: 'Got it. Guests can view upcoming dates, book seats or packages, and get instant digital passes on their phone.',
    turn2Tip: 'Every booking can carry a unique pass code so your gate or front desk verifies people in 2 seconds.',
    defaultModules: ['Event & Seat Catalog', 'Instant Digital Pass Codes', 'Guest Check-In Scanner', 'Admin Seat & Schedule Tally'],
    scopeAssurance: 'Full booking flow, digital pass verification, and admin tally included.',
  },
  beauty_services: {
    industryLabel: 'Booking & Service Studio',
    turn1Ack: 'Got it. Customers can pick a service, choose an available time or pickup slot, and get quick updates.',
    turn2Tip: 'Upfront deposits or automatic WhatsApp confirmations help stop last-minute no-shows.',
    defaultModules: ['Service & Price Menu', 'Time-Slot Booking Calendar', 'WhatsApp Confirmations', 'Owner Schedule Manager'],
    scopeAssurance: 'Full service menu, booking calendar, and owner schedule control included.',
  },
  consulting_corporate: {
    industryLabel: 'Consulting & Client Portal',
    turn1Ack: 'Got it. Visitors can see what you offer, book a session or request a quote, and get instant confirmation.',
    turn2Tip: 'Clear packages and direct booking turn cold visitors into confirmed sessions without endless back-and-forth.',
    defaultModules: ['Services & Packages View', 'Online Session Booking', 'Client Request Intake', 'Admin Schedule & Records'],
    scopeAssurance: 'Full client site, booking system, and admin records included.',
  },
  universal_custom: {
    industryLabel: 'Custom Digital Platform',
    turn1Ack: 'Got it. We will map out the main user screens and an admin dashboard so you can manage everything easily.',
    defaultModules: ['Main User Action Hub', 'Live Request & Status Tracker', 'Owner Admin Control Desk', 'Saved Records & Alerts'],
    scopeAssurance: 'Full custom user screens, admin dashboard, and cloud records included.',
  },
};

function makeDomainSlug(brand: string): string {
  const words = brand
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let slug = '';
  for (const w of words) {
    if (!slug) {
      slug = w.slice(0, 22);
    } else if (slug.length + w.length <= 22) {
      slug += w;
    } else {
      break;
    }
  }
  return `${slug || 'aliaxproject'}.com`;
}

function trimUpperTag(brand: string, maxLen = 28): string {
  const upper = brand.toUpperCase().replace(/\s+/g, ' ').trim();
  if (upper.length <= maxLen) return upper;
  const slice = upper.slice(0, maxLen).trim();
  const lastSpace = slice.lastIndexOf(' ');
  if (lastSpace >= 10) return slice.slice(0, lastSpace).trim();
  return slice;
}

function isGenericIndustry(industry: string): boolean {
  const lower = (industry || '').trim().toLowerCase();
  return !lower || lower === 'custom software' || lower === 'custom business software' || lower === 'custom digital platform';
}

export function runInstantScopingTurn(params: {
  userMessage: string;
  history: ScopingMessageRow[];
  projectType: ProjectType;
  prevSpec: ExtractedSpec;
}): InstantScopingResult {
  const { userMessage, history, projectType, prevSpec } = params;
  const substantivePriorTurns = history.filter(
    (m) => m.role === 'user' && !OPENING_PRESETS.has(m.content.trim().toLowerCase())
  ).length;
  const userTurnNumber = substantivePriorTurns + 1;

  const signals = extractClientSignals(history, userMessage, prevSpec, projectType);
  const meta = DOMAIN_META[signals.domain];

  const platformsText =
    signals.devicePref === 'phones_only'
      ? 'Android & iPhone'
      : signals.devicePref === 'laptops_only'
      ? 'Laptops & Desktop Computers'
      : signals.devicePref === 'phones_and_laptops'
      ? 'Phones, Tablets & Laptops'
      : projectType === 'mobile_app'
      ? 'Android & iOS Phones'
      : projectType === 'website'
      ? 'Mobile & Desktop Web'
      : 'Mobile App & Web Portal';

  // Preserve previously extracted AI modules/notes/industry during mid-conversation failover!
  const prevModules = Array.isArray(prevSpec.keyModules) ? prevSpec.keyModules.filter(Boolean) : [];
  const mergedModules = Array.from(
    new Set([
      ...prevModules,
      ...meta.defaultModules,
      ...signals.detectedFeatures,
    ])
  ).filter((mod) => {
    if (signals.paymentPref === 'no_payment' && /paystack|checkout|payment|giving|dues|receipt/i.test(mod)) {
      return false;
    }
    if (signals.paymentPref === 'bank_transfer' && /paystack|pay\s+online|online\s+pay/i.test(mod)) {
      return false;
    }
    return true;
  }).slice(0, 5);

  const notes: string[] = Array.isArray(prevSpec.nigerianOperationalNotes)
    ? prevSpec.nigerianOperationalNotes.filter((n) => {
        if (!n) return false;
        if (signals.paymentPref === 'no_payment' && /paystack|payment|transfer|receipt/i.test(n)) return false;
        if (signals.paymentPref === 'bank_transfer' && /paystack|pay\s+online|online\s+pay/i.test(n)) return false;
        return true;
      })
    : [];

  if (
    meta.turn2Tip &&
    !(signals.paymentPref === 'no_payment' && /paystack|pay|transfer|receipt/i.test(meta.turn2Tip)) &&
    !(signals.paymentPref === 'bank_transfer' && /paystack|pay\s+online|online\s+pay/i.test(meta.turn2Tip)) &&
    !notes.includes(meta.turn2Tip)
  ) {
    notes.push(meta.turn2Tip);
  }
  if (signals.city && !notes.some((n) => n.includes(signals.city))) {
    notes.push(`Tailored for operations in ${signals.city}.`);
  }
  if (signals.paymentPref === 'no_payment') {
    notes.push('No payment gateway needed; focused on user access and instant alerts.');
  } else if (signals.paymentPref === 'bank_transfer') {
    notes.push('Configured for direct bank transfer and receipt confirmation.');
  } else if (signals.paymentPref === 'online_paystack') {
    notes.push('Configured for online Paystack checkout and instant receipts.');
  } else if (signals.paymentPref === 'both_payments') {
    notes.push('Supports both Paystack online checkout and manual bank transfers.');
  } else if (signals.paymentPref === 'pins_only') {
    notes.push('Offline scratch PIN activation only, no internet needed.');
  } else if (signals.paymentPref === 'pins_and_online') {
    notes.push('Supports both online Paystack checkout and offline scratch PINs.');
  }

  const preservedIndustry =
    !isGenericIndustry(prevSpec.industry) && signals.domain === 'universal_custom'
      ? prevSpec.industry
      : !isGenericIndustry(prevSpec.industry)
      ? prevSpec.industry
      : meta.industryLabel;

  const extractedSpec: ExtractedSpec = {
    businessName: signals.brandName || prevSpec.businessName || '',
    projectTitle:
      signals.brandName ||
      prevSpec.projectTitle ||
      (projectType === 'mobile_app'
        ? 'Custom Mobile App'
        : projectType === 'website'
        ? 'Custom Website'
        : 'Website & Mobile App'),
    industry: preservedIndustry,
    coreSummary: signals.coreIdea || prevSpec.coreSummary || userMessage.trim(),
    targetUsers: prevSpec.targetUsers || 'Users & Admin',
    platforms: platformsText,
    keyModules: mergedModules.length > 0 ? mergedModules : meta.defaultModules,
    scopeAssuranceBadge: prevSpec.scopeAssuranceBadge || meta.scopeAssurance,
    nigerianOperationalNotes: Array.from(new Set(notes)).slice(0, 3),
  };

  // Handle ultra-vague Turn 1 (e.g. "my business") cleanly before asking device/payment
  if (userTurnNumber === 1 && signals.isUltraVague) {
    const replies = [
      'Got it. Tell me in 1 short sentence what people should do on it, like buying items, booking a service, or tracking orders.',
    ];
    return {
      reply: replies[0],
      replies,
      suggestedReplies: [],
      readinessPercent: 32,
      isReadyForPreview: false,
      extractedSpec,
      usedFallback: true,
    };
  }

  // Ask device preference if not already known and early in flow
  if (userTurnNumber <= 2 && signals.devicePref === 'unknown') {
    const cityPhrase = signals.city ? ` for your users in ${signals.city}` : '';
    const ack =
      signals.domain === 'universal_custom' && signals.brandName
        ? `Got it. We will set up ${signals.brandName}${cityPhrase} with clear user screens and an admin panel.`
        : cityPhrase
        ? `${meta.turn1Ack.replace(/\.$/, '')}${cityPhrase}.`
        : meta.turn1Ack;

    const q =
      signals.domain === 'cbt_school'
        ? 'Will students use it on school laptops, phones, or both?'
        : 'Will people use this mostly on phones, laptops, or both?';

    const replies = [ack, q];
    return {
      reply: replies.join('\n\n'),
      replies,
      suggestedReplies: ['Phones only', 'Phones & laptops'],
      readinessPercent: 45,
      isReadyForPreview: false,
      extractedSpec,
      usedFallback: true,
    };
  }

  // Ask payment / access preference if not already known
  if (signals.paymentPref === 'unknown' && userTurnNumber <= 3) {
    const isCbt = signals.domain === 'cbt_school';
    const q = isCbt
      ? 'How should students unlock access: online payment, scratch PINs, or both?'
      : 'Will people pay inside it, send bank transfers, or is no payment needed?';

    const replies = meta.turn2Tip ? [meta.turn2Tip, q] : [q];
    return {
      reply: replies.join('\n\n'),
      replies,
      suggestedReplies: isCbt
        ? ['Online + scratch PINs', 'Scratch PINs only']
        : ['Pay online', 'Bank transfer', 'No payment needed'],
      readinessPercent: 72,
      isReadyForPreview: false,
      extractedSpec,
      usedFallback: true,
    };
  }

  // Ask for brand/project name if still unknown and user hasn't declined
  if (!signals.brandName && !signals.userDeclinedName && userTurnNumber <= 3) {
    const replies = signals.invalidNameAttempt
      ? [
          'Please type a short project or brand name (2 to 4 words), or tap "I don\'t have a name yet" below.',
        ]
      : ['What name should we put on this project?'];
    return {
      reply: replies[0],
      replies,
      suggestedReplies: ["I don't have a name yet"],
      readinessPercent: 88,
      isReadyForPreview: false,
      extractedSpec,
      usedFallback: true,
    };
  }

  // Ready! Assign realistic domain working name if user declined or didn't supply one
  let usedWorkingName = false;
  if (!extractedSpec.businessName) {
    extractedSpec.businessName = deriveWorkingName(signals.domain, signals.coreIdea, projectType);
    extractedSpec.projectTitle = extractedSpec.businessName;
    usedWorkingName = true;
  }

  const finalReplies = usedWorkingName
    ? [
        `We prepared your blueprint under the working name ${extractedSpec.businessName}. You can change the name anytime with a Senior Expert.`,
        'Tap View System Blueprint below to inspect your full layout.',
      ]
    : [
        `${extractedSpec.businessName} is ready for your interactive system blueprint.`,
        'Tap View System Blueprint below to see how every screen connects.',
      ];

  return {
    reply: finalReplies.join('\n\n'),
    replies: finalReplies,
    suggestedReplies: [],
    readinessPercent: 100,
    isReadyForPreview: true,
    extractedSpec,
    usedFallback: true,
  };
}

interface DomainBlueprintSeed {
  archetype: BlueprintArchetype;
  palette: BlueprintPaletteId;
  tagline: string;
  brandSubtitle: string;
  statusBadge: string;
  pillars: BlueprintPillar[];
  sidebarItems: string[];
  topActionLabel: string;
  heroHeadline: (brand: string, city: string, coreIdea: string) => string;
  heroTags: string[];
  modeLabel: string;
  modeTabs: string[];
  subFilters: string[];
  tiles: BlueprintTile[];
  primaryCtaLabel: string;
  mobileScreen: BlueprintArchitecture['mobileScreen'];
  systemCards: BlueprintSystemCard[];
}

function getDomainBlueprintSeed(domain: InstantDomainId): DomainBlueprintSeed {
  switch (domain) {
    case 'cbt_school':
      return {
        archetype: 'workspace_portal',
        palette: 'navy_gold',
        tagline: 'Offline Exam & Past Questions Suite',
        brandSubtitle: 'OFFLINE EXAM & PAST QUESTIONS SUITE',
        statusBadge: 'Offline Mode Active',
        pillars: [
          { title: '100% Offline Ready', subtitle: 'School Lab & Student Laptops', tone: 'primary' },
          { title: 'WAEC, NECO & UTME', subtitle: 'Random, Yearly & Topic-Wise', tone: 'accent' },
          { title: 'Dual Access', subtitle: 'Paystack Online & Offline PINs', tone: 'green' },
        ],
        sidebarItems: ['Exam Hub', 'WAEC Questions', 'NECO Questions', 'UTME / JAMB', 'School CBT', 'Results'],
        topActionLabel: 'Activate / Enter PIN',
        heroHeadline: (_b, city) =>
          `Offline CBT & Past Questions${city ? ` in ${city}` : ''} — Write Exams Without Internet`,
        heroTags: ['Pre-Loaded WAEC/NECO/UTME', 'School Term Exams', 'Instant Scoring'],
        modeLabel: 'Select Exam & Practice Mode',
        modeTabs: ['WAEC', 'NECO', 'UTME / JAMB', 'School Internal CBT'],
        subFilters: ['Random Mode', 'Yearly Mode', 'Topic-Wise'],
        tiles: [
          { title: 'Mathematics', subtitle: '40 timed objective questions', priceOrMeta: '1990–2025', badge: 'CORE', icon: 'calc', actionLabel: 'Select' },
          { title: 'English Language', subtitle: 'Comprehension and lexis', priceOrMeta: '60 Mins', badge: 'CORE', icon: 'book', actionLabel: 'Select' },
          { title: 'Physics & Chem', subtitle: 'Formulas and built-in calc', priceOrMeta: 'Timed Test', badge: 'SCIENCE', icon: 'flask', actionLabel: 'Select' },
          { title: 'Biology & Econs', subtitle: 'Instant score breakdown', priceOrMeta: 'Auto Grade', badge: 'POPULAR', icon: 'chart', actionLabel: 'Select' },
        ],
        primaryCtaLabel: 'Start Offline CBT Test',
        mobileScreen: {
          title: 'LIVE CBT EXAM SCREEN',
          statusLeft: 'UTME · Yearly Mode',
          statusRight: '01:45:00',
          headline: 'Question 12 of 40',
          rows: [
            { label: '(A) Speed stays constant', value: 'Option A' },
            { label: '(B) Velocity changes uniformly', value: 'Selected', active: true },
            { label: '(C) Zero net force acts', value: 'Option C' },
            { label: '(D) Energy reduces steadily', value: 'Option D' },
          ],
          footerStatus: 'Saves offline and syncs scores straight to Admin PC',
        },
        systemCards: [
          {
            title: 'SCHOOL BULK UPLOADER',
            description: 'Upload internal school exams in bulk using Word or Excel for term tests.',
            kind: 'action_button',
            accent: 'primary',
            items: ['+ Bulk Upload Exam'],
          },
          {
            title: 'PAYMENT & PIN ACCESS',
            description: 'Students unlock access online or with printed school PIN cards.',
            kind: 'dual_tiles',
            accent: 'accent',
            items: ['Paystack Online', 'Offline PIN Code'],
          },
          {
            title: 'ADMIN LAB SCORE SYNC',
            description: 'Students write offline in the lab; all scores sync straight to Admin PC.',
            kind: 'checklist',
            accent: 'green',
            items: ['Instant Result Sheets', 'Class Ranking Export', 'Zero Internet Needed'],
          },
        ],
      };

    case 'food_restaurant':
      return {
        archetype: 'marketplace_store',
        palette: 'crimson_slate',
        tagline: 'Hot Meals & Fast Local Delivery',
        brandSubtitle: 'FOOD ORDERING & DELIVERY PLATFORM',
        statusBadge: 'Kitchen Live',
        pillars: [
          { title: 'Fast Menu Order', subtitle: 'Browse Meals in 30 Seconds', tone: 'primary' },
          { title: 'Live Kitchen Desk', subtitle: 'Accept & Dispatch From Phone', tone: 'accent' },
          { title: 'Easy Checkout', subtitle: 'Paystack, Transfer & WhatsApp', tone: 'green' },
        ],
        sidebarItems: ['Hot Meals', 'Native Soups', 'Grills & Sides', 'Chilled Drinks', 'Bulk Trays', 'Track Order'],
        topActionLabel: 'Open Food Cart',
        heroHeadline: (_b, city) =>
          `Order Fresh Hot Meals Online${city ? ` Across ${city}` : ''} — Delivered Fast`,
        heroTags: ['Fresh Kitchen Menu', 'Fast Local Dispatch', 'Instant WhatsApp Receipt'],
        modeLabel: 'Kitchen Menu Categories',
        modeTabs: ['Main Bowls', 'Native Soups', 'Grills & Sides', 'Drinks'],
        subFilters: ['Ready Now', 'Chef Combos'],
        tiles: [
          { title: 'Party Jollof Pack', subtitle: 'Smoky jollof with grilled chicken', priceOrMeta: '₦5,500', badge: 'BEST SELLER', icon: 'bag', actionLabel: 'Add Pack' },
          { title: 'Egusi & Pounded Yam', subtitle: 'Rich soup with tender goat meat', priceOrMeta: '₦7,200', badge: 'HOT MEAL', icon: 'heart', actionLabel: 'Add Bowl' },
          { title: 'Peppered Turkey Grill', subtitle: 'Spicy grilled turkey and plantain', priceOrMeta: '₦6,800', badge: 'SPICY', icon: 'bolt', actionLabel: 'Add Pack' },
          { title: 'Family Combo Tray', subtitle: 'Feeds 4 with chilled drinks', priceOrMeta: '₦22,000', badge: 'COMBO', icon: 'cart', actionLabel: 'Order' },
        ],
        primaryCtaLabel: 'Checkout Meal Order',
        mobileScreen: {
          title: 'KITCHEN ORDER DESK',
          statusLeft: 'Incoming Order',
          statusRight: 'Live',
          headline: 'New Lunch Order',
          rows: [
            { label: 'Order Items', value: '2x Jollof + Drinks', active: true },
            { label: 'Delivery Area', value: 'Express Drop-Off' },
            { label: 'Order Total', value: '₦12,400' },
            { label: 'WhatsApp Update', value: 'Sent to Customer' },
          ],
          footerStatus: 'Synced live between customer screen and kitchen phone',
        },
        systemCards: [
          {
            title: 'KITCHEN ORDER APPROVAL',
            description: 'Accept incoming meal orders and trigger rider pickup in one tap.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Accept Order', 'Decline'],
          },
          {
            title: 'CHECKOUT & TRANSFERS',
            description: 'Accept online Paystack cards or confirm bank transfer receipts cleanly.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'RIDER & WHATSAPP ALERTS',
            description: 'Send order locations to riders and keep customers updated live.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Instant WhatsApp Alerts', 'Rider Dispatch Note', 'Daily Order Tally'],
          },
        ],
      };

    case 'ecommerce_market':
      return {
        archetype: 'marketplace_store',
        palette: 'orange_charcoal',
        tagline: 'Online Store & Verified Marketplace',
        brandSubtitle: 'ONLINE STORE & MARKETPLACE SYSTEM',
        statusBadge: 'Store Live',
        pillars: [
          { title: 'Clean Storefront', subtitle: 'Fast Mobile & Desktop Browsing', tone: 'primary' },
          { title: 'Admin Approval', subtitle: 'Full Owner Control Dashboard', tone: 'accent' },
          { title: 'Direct WhatsApp & Pay', subtitle: 'Instant Checkout or Seller Chat', tone: 'green' },
        ],
        sidebarItems: ['Featured', 'Top Deals', 'Categories', 'New Arrivals', 'Verified Items', 'Orders'],
        topActionLabel: 'View Cart / Post',
        heroHeadline: (b, city) =>
          `Shop & Order Directly on ${b}${city ? ` in ${city}` : ''} With Full Confidence`,
        heroTags: ['Featured Deals', '100% Admin-Checked', 'Direct WhatsApp'],
        modeLabel: 'Browse Categories',
        modeTabs: ['Featured Deals', 'New Arrivals', 'Top Rated', 'Best Sellers'],
        subFilters: ['In Stock', 'Sort: Price ₦'],
        tiles: [
          { title: 'Featured Item Pack', subtitle: 'Verified quality & fast delivery', priceOrMeta: '₦45,000', badge: 'FEATURED', icon: 'bag', actionLabel: 'WhatsApp' },
          { title: 'Popular Collection', subtitle: 'Curated styles ready to ship', priceOrMeta: '₦28,000', badge: 'POPULAR', icon: 'cart', actionLabel: 'WhatsApp' },
          { title: 'Bulk / Pro Bundle', subtitle: 'Best value for repeat buyers', priceOrMeta: '₦120,000', badge: 'VERIFIED', icon: 'shield', actionLabel: 'WhatsApp' },
          { title: 'Express Dispatch Item', subtitle: 'Same-day local pickup available', priceOrMeta: '₦18,500', badge: 'NEW', icon: 'truck', actionLabel: 'WhatsApp' },
        ],
        primaryCtaLabel: 'Browse Full Catalog',
        mobileScreen: {
          title: 'MOBILE STORE VIEW',
          statusLeft: 'Verified Catalog',
          statusRight: 'Live',
          headline: 'Quick Order Summary',
          rows: [
            { label: 'Selected Item', value: 'Featured Pack', active: true },
            { label: 'Item Price', value: '₦45,000' },
            { label: 'Delivery Option', value: 'Doorstep Delivery' },
            { label: 'Confirmation', value: 'Direct WhatsApp' },
          ],
          footerStatus: 'Works smoothly on Android, iPhone, and desktop browsers',
        },
        systemCards: [
          {
            title: 'ADMIN APPROVAL GATE',
            description: 'Approve or reject incoming listings and orders before they go live.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Reject'],
          },
          {
            title: 'PAYMENTS & ORDER FEES',
            description: 'Collect online Paystack checkout or verify bank transfer receipts.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'ADS & WHATSAPP ROUTER',
            description: 'Built ready for Facebook and Instagram ads with instant WhatsApp leads.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Facebook & IG Pixel', 'Direct WhatsApp Lead', 'Daily Sales Records'],
          },
        ],
      };

    case 'real_estate':
      return {
        archetype: 'marketplace_store',
        palette: 'forest_emerald',
        tagline: 'Verified Properties & Inspection Desk',
        brandSubtitle: 'VERIFIED PROPERTY & BOOKING PLATFORM',
        statusBadge: 'Verified Listings',
        pillars: [
          { title: 'Verified Homes', subtitle: '100% Owner-Approved Listings', tone: 'primary' },
          { title: 'Smart Filters', subtitle: 'Filter by Location & Price', tone: 'accent' },
          { title: 'Direct Inspections', subtitle: 'Book Viewings & WhatsApp Chat', tone: 'green' },
        ],
        sidebarItems: ['Apartments', 'Lands & Plots', 'Shortlets', 'Commercial', 'Estates', 'Inspections'],
        topActionLabel: 'Book Inspection',
        heroHeadline: (_b, city) =>
          `Find Verified Properties${city ? ` in ${city}` : ''} — Book Inspections Directly`,
        heroTags: ['Verified Documents', 'Direct Inspections', 'Instant WhatsApp'],
        modeLabel: 'Available Properties',
        modeTabs: ['Featured Homes', 'Shortlets', 'Rent', 'Buy'],
        subFilters: ['Verified Only', 'Sort: Price ₦'],
        tiles: [
          { title: '3-Bed Terrace Duplex', subtitle: 'Serviced estate with 24/7 power', priceOrMeta: '₦85,000,000', badge: 'VERIFIED', icon: 'home', actionLabel: 'Inspect' },
          { title: '2-Bed Serviced Flat', subtitle: 'Modern finish, move-in ready', priceOrMeta: '₦4,500,000/yr', badge: 'FEATURED', icon: 'building', actionLabel: 'Inspect' },
          { title: 'Luxury Shortlet Suite', subtitle: 'Wi-Fi, power, gated security', priceOrMeta: '₦75,000/night', badge: 'AVAILABLE', icon: 'calendar', actionLabel: 'Book' },
          { title: 'Dry Table Land 600sqm', subtitle: 'Survey and C of O verified', priceOrMeta: '₦28,000,000', badge: 'C OF O', icon: 'shield', actionLabel: 'WhatsApp' },
        ],
        primaryCtaLabel: 'Schedule Property Viewing',
        mobileScreen: {
          title: 'INSPECTION PASS',
          statusLeft: 'Confirmed Viewing',
          statusRight: 'Open',
          headline: 'Property Inspection Slot',
          rows: [
            { label: 'Property', value: '3-Bed Terrace Duplex', active: true },
            { label: 'Viewing Time', value: 'Tomorrow, 11:00 AM' },
            { label: 'Agent Assigned', value: 'Verified Lead Desk' },
            { label: 'Map Pin', value: 'Sent on WhatsApp' },
          ],
          footerStatus: 'All client inquiries and viewing dates sync to your Admin Panel',
        },
        systemCards: [
          {
            title: 'LISTING APPROVAL GATE',
            description: 'Review and approve every property before it appears to buyers.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Reject'],
          },
          {
            title: 'BOOKING & DEPOSIT PAY',
            description: 'Accept shortlet payments or inspection bookings via Paystack or transfer.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'CLIENT LEAD TRACKER',
            description: 'Save every buyer phone number, preferred budget, and viewing history.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Direct WhatsApp Routing', 'Inspection Calendar', 'Ad Tracking Ready'],
          },
        ],
      };

    case 'clinic_health':
      return {
        archetype: 'service_booking',
        palette: 'forest_emerald',
        tagline: 'Online Doctor & Lab Booking Portal',
        brandSubtitle: 'HEALTHCARE & DIAGNOSTIC PORTAL',
        statusBadge: 'Clinic Live',
        pillars: [
          { title: 'Verified Doctors', subtitle: 'Easy Online Slot Booking', tone: 'primary' },
          { title: 'Diagnostic Labs', subtitle: 'Fast Test Booking & Results', tone: 'accent' },
          { title: 'WhatsApp Slips', subtitle: 'Instant Phone Alerts & Passes', tone: 'green' },
        ],
        sidebarItems: ['Book Visit', 'Lab Tests', 'Doctors', 'My Visits', 'Clinic Admin'],
        topActionLabel: 'Book Appointment',
        heroHeadline: (_b, city) =>
          `Book Doctor Visits & Lab Tests Online${city ? ` in ${city}` : ''} Without Long Queues`,
        heroTags: ['WhatsApp Slips', 'Confirmed Time Slots', 'Zero Long Queue'],
        modeLabel: 'Available Healthcare Services',
        modeTabs: ['Doctor Visits', 'Lab Tests', 'Specialist Care', 'Health Checks'],
        subFilters: ['Today Slots', 'Weekend Care'],
        tiles: [
          { title: 'General Checkup', subtitle: 'Consultation with duty doctor', priceOrMeta: '₦5,000', badge: 'POPULAR', icon: 'heart', actionLabel: 'Book' },
          { title: 'Full Blood Count', subtitle: 'Comprehensive lab screening', priceOrMeta: '₦8,500', badge: 'SAME DAY', icon: 'flask', actionLabel: 'Select' },
          { title: 'Prenatal Visit', subtitle: 'Specialist antenatal session', priceOrMeta: '₦7,000', badge: 'OPEN', icon: 'calendar', actionLabel: 'Book' },
          { title: 'Full Health Panel', subtitle: 'Heart, sugar, and lipid check', priceOrMeta: '₦15,000', badge: 'FAST RESULT', icon: 'file', actionLabel: 'Select' },
        ],
        primaryCtaLabel: 'Confirm Appointment',
        mobileScreen: {
          title: 'APPOINTMENT PASS',
          statusLeft: 'Clinic Booking',
          statusRight: 'Confirmed',
          headline: 'Doctor Consultation Slot',
          rows: [
            { label: 'Session Time', value: 'Tomorrow, 10:00 AM', active: true },
            { label: 'Service Type', value: 'General Checkup' },
            { label: 'Booking Slip', value: 'Sent to WhatsApp' },
            { label: 'Front Desk', value: 'Synced Live' },
          ],
          footerStatus: 'Synced directly to your clinic front desk calendar',
        },
        systemCards: [
          {
            title: 'SLOT & ROOM CONTROL',
            description: 'Confirm or reschedule appointments cleanly to stop double bookings.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Accept Slot', 'Reschedule'],
          },
          {
            title: 'PAYMENT VERIFICATION',
            description: 'Confirm upfront Paystack payments or clinic bank transfer receipts.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'WHATSAPP REMINDERS',
            description: 'Send booking passes, clinic directions, and prep notes automatically.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Booking Slip Sent', 'Appointment Reminder', 'Patient History Log'],
          },
        ],
      };

    case 'logistics_dispatch':
      return {
        archetype: 'mobile_app_suite',
        palette: 'royal_amber',
        tagline: 'On-Demand Dispatch & Live Tracking',
        brandSubtitle: 'DISPATCH & LIVE DELIVERY TRACKING',
        statusBadge: 'Riders Active',
        pillars: [
          { title: 'Live Tracking', subtitle: 'Real-Time Rider Updates', tone: 'primary' },
          { title: 'Dispatch Control', subtitle: 'Assign Nearby Riders Fast', tone: 'accent' },
          { title: 'Proof of Delivery', subtitle: 'OTP & Photo Drop-Off Logs', tone: 'green' },
        ],
        sidebarItems: ['Active Trips', 'Book Rider', 'Rider Fleet', 'History'],
        topActionLabel: 'New Delivery',
        heroHeadline: (_b, city) =>
          `Book Dispatch Riders & Track Deliveries${city ? ` Across ${city}` : ''} Live`,
        heroTags: ['Same-Day Pickup', 'Live Rider Status', 'Instant Dispatch Alert'],
        modeLabel: 'Main Dispatch Actions',
        modeTabs: ['Active Trips', 'Book Pickup', 'Completed'],
        subFilters: ['Express', 'Same Day'],
        tiles: [
          { title: 'Express Pickup', subtitle: 'Fast city-wide dispatch', priceOrMeta: '₦2,500', badge: 'FAST', icon: 'truck', actionLabel: 'Book' },
          { title: 'Bulk Business Runs', subtitle: 'Multi-stop merchant drops', priceOrMeta: '₦4,500', badge: 'MERCHANT', icon: 'bag', actionLabel: 'Book' },
          { title: 'Priority Parcel', subtitle: 'Direct hand-to-hand drop', priceOrMeta: '₦3,200', badge: 'PRIORITY', icon: 'bolt', actionLabel: 'Book' },
          { title: 'Secure Documents', subtitle: 'Signed OTP confirmation', priceOrMeta: '₦3,000', badge: 'VERIFIED', icon: 'shield', actionLabel: 'Book' },
        ],
        primaryCtaLabel: 'Request Instant Rider',
        mobileScreen: {
          title: 'RIDER ACTIVE TRIP',
          statusLeft: 'Live Route',
          statusRight: 'En Route',
          headline: 'Drop-off In Progress',
          rows: [
            { label: 'Pickup Status', value: 'Picked Up · 10:15 AM', active: true },
            { label: 'Rider ETA', value: '12 mins away' },
            { label: 'Receiver Alert', value: 'WhatsApp Sent' },
            { label: 'Delivery OTP', value: 'Required at Drop-off' },
          ],
          footerStatus: 'Synced live between rider app and central dispatch desk',
        },
        systemCards: [
          {
            title: 'DISPATCH ASSIGNMENT',
            description: 'Accept incoming pickup orders and assign the nearest available rider.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Accept Order', 'Decline'],
          },
          {
            title: 'PAYMENT VERIFICATION',
            description: 'Confirm Paystack checkout or customer bank transfer receipts fast.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'DELIVERY PROOF LOGS',
            description: 'Save drop-off OTP codes, photos, and rider daily earnings automatically.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Customer OTP Confirm', 'Drop-Off Photo Proof', 'Daily Rider Tally'],
          },
        ],
      };

    case 'lending_fintech':
      return {
        archetype: 'mobile_app_suite',
        palette: 'royal_amber',
        tagline: 'Mobile Credit, Savings & Ledger App',
        brandSubtitle: 'MOBILE CREDIT & REPAYMENT SYSTEM',
        statusBadge: 'Installable App',
        pillars: [
          { title: 'Fast KYC Intake', subtitle: 'ID, Bank & Guarantor Check', tone: 'primary' },
          { title: 'Approval Control', subtitle: 'Review Risk Before Release', tone: 'accent' },
          { title: 'Auto Ledger', subtitle: 'Track Every Balance Live', tone: 'green' },
        ],
        sidebarItems: ['Overview', 'Apply', 'Schedule', 'Records'],
        topActionLabel: 'New Request',
        heroHeadline: (_b, city) =>
          `Manage Requests, Approvals & Repayments${city ? ` in ${city}` : ''} From One Clean App`,
        heroTags: ['3-Min KYC', 'Guarantor Verification', 'Auto Due Reminders'],
        modeLabel: 'Main Account Actions',
        modeTabs: ['Apply', 'Schedule', 'History'],
        subFilters: ['Active', 'Cleared'],
        tiles: [
          { title: 'Submit Request', subtitle: 'Upload ID & income proof', priceOrMeta: '3 Mins', badge: 'KYC', icon: 'wallet', actionLabel: 'Start' },
          { title: 'Guarantor Check', subtitle: 'Phone OTP confirmation', priceOrMeta: 'Verified', badge: 'REQUIRED', icon: 'shield', actionLabel: 'Verify' },
          { title: 'Repayment Plan', subtitle: 'Clear dates & balances', priceOrMeta: 'Auto Track', badge: 'LIVE', icon: 'calendar', actionLabel: 'View' },
          { title: 'Account Ledger', subtitle: 'Download full statements', priceOrMeta: 'PDF / CSV', badge: 'SAVED', icon: 'chart', actionLabel: 'Open' },
        ],
        primaryCtaLabel: 'Start Application Flow',
        mobileScreen: {
          title: 'LIVE ACCOUNT TRACKER',
          statusLeft: 'Active Schedule',
          statusRight: 'Synced',
          headline: 'Account Schedule Summary',
          rows: [
            { label: 'Approved Balance', value: '₦250,000', active: true },
            { label: 'Next Due Date', value: '28th · ₦45,000' },
            { label: 'Guarantor Status', value: 'Verified' },
            { label: 'WhatsApp Reminder', value: 'Scheduled' },
          ],
          footerStatus: 'Installable web app synced live to your Admin Ledger',
        },
        systemCards: [
          {
            title: 'APPROVAL & RELEASE GATE',
            description: 'Inspect borrower KYC and guarantor details before approving release.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Decline'],
          },
          {
            title: 'REPAYMENT COLLECTION',
            description: 'Collect online Paystack repayments or verify bank transfer receipts.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'LEDGER & DUE ALERTS',
            description: 'Send automatic WhatsApp reminders and keep permanent audit sheets.',
            kind: 'checklist',
            accent: 'accent',
            items: ['WhatsApp Due Reminders', 'Overdue Watchlist', 'Export Excel Ledger'],
          },
        ],
      };

    case 'church_community':
      return {
        archetype: 'workspace_portal',
        palette: 'navy_gold',
        tagline: 'Member Hub, Events & Updates Portal',
        brandSubtitle: 'COMMUNITY & MEMBER PORTAL',
        statusBadge: 'Community Live',
        pillars: [
          { title: 'Member Hub', subtitle: 'Updates, Media & Groups', tone: 'primary' },
          { title: 'Event Sign-Up', subtitle: 'Fast Registration on Phones', tone: 'accent' },
          { title: 'Admin Directory', subtitle: 'Manage Members & Records', tone: 'green' },
        ],
        sidebarItems: ['Home Hub', 'Announcements', 'Events', 'Groups', 'Media / Notes', 'Admin Desk'],
        topActionLabel: 'Join / Register',
        heroHeadline: (b, city) =>
          `Stay Connected With ${b}${city ? ` in ${city}` : ''} — Events, Updates & Member Hub`,
        heroTags: ['Mobile Friendly', 'Instant Updates', 'Member Directory'],
        modeLabel: 'Community Sections',
        modeTabs: ['Upcoming Events', 'Groups', 'Messages', 'Resources'],
        subFilters: ['This Week', 'Open Groups'],
        tiles: [
          { title: 'Weekly Gatherings', subtitle: 'Schedules & seat registration', priceOrMeta: 'Open Now', badge: 'LIVE', icon: 'calendar', actionLabel: 'Register' },
          { title: 'Audio & Notes', subtitle: 'Listen or read anytime on phone', priceOrMeta: 'Archive', badge: 'UPDATED', icon: 'book', actionLabel: 'Open' },
          { title: 'Volunteer & Units', subtitle: 'Join active teams & departments', priceOrMeta: '12 Groups', badge: 'JOIN', icon: 'users', actionLabel: 'Join' },
          { title: 'Member Requests', subtitle: 'Submit enquiries or support needs', priceOrMeta: 'Direct', badge: 'PRIVATE', icon: 'heart', actionLabel: 'Send' },
        ],
        primaryCtaLabel: 'Open Member Portal',
        mobileScreen: {
          title: 'MEMBER MOBILE VIEW',
          statusLeft: 'Weekly Update',
          statusRight: 'Active',
          headline: 'Upcoming Program',
          rows: [
            { label: 'Next Gathering', value: 'Sunday · 8:00 AM', active: true },
            { label: 'Venue / Stream', value: 'Main Hall + Online' },
            { label: 'Member Check-In', value: '1-Tap Confirm' },
            { label: 'WhatsApp Notice', value: 'Sent to Members' },
          ],
          footerStatus: 'Updates publish straight from Admin Desk to member phones',
        },
        systemCards: [
          {
            title: 'MEMBER & GROUP APPROVAL',
            description: 'Approve new member sign-ups, group joins, and event seats cleanly.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Hold'],
          },
          {
            title: 'GIVING & DUES SUPPORT',
            description: 'Optional online Paystack giving or verified bank transfer records.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'BROADCAST & RECORDS',
            description: 'Send WhatsApp announcements and keep a clean searchable directory.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Member Attendance Log', 'WhatsApp Announcements', 'Post Updates Anytime'],
          },
        ],
      };

    case 'payroll_inventory':
      return {
        archetype: 'workspace_portal',
        palette: 'navy_gold',
        tagline: 'Operations, Stock & Staff Control Desk',
        brandSubtitle: 'OPERATIONS, PAYROLL & INVENTORY SUITE',
        statusBadge: 'Cloud Synced',
        pillars: [
          { title: 'Daily Control', subtitle: 'Track Sales, Stock & Staff', tone: 'primary' },
          { title: 'Auto Calculations', subtitle: 'Zero Spreadsheet Mistakes', tone: 'accent' },
          { title: 'Printable Reports', subtitle: 'Instant PDF & Excel Sheets', tone: 'green' },
        ],
        sidebarItems: ['Dashboard', 'Daily Entries', 'Inventory / Staff', 'Approvals', 'Reports', 'Settings'],
        topActionLabel: '+ New Record',
        heroHeadline: (b, city) =>
          `${b}${city ? ` (${city})` : ''} — Real-Time Records, Reports & Staff Permissions`,
        heroTags: ['Multi-Device Sync', 'Role Permissions', 'PDF & Excel Export'],
        modeLabel: 'Core Operations Modules',
        modeTabs: ['Overview', 'Stock / Payroll', 'Staff Logs', 'Reports'],
        subFilters: ['Today', 'This Month'],
        tiles: [
          { title: 'Daily Tally Sheet', subtitle: 'Track inflows and stock live', priceOrMeta: 'Live Sync', badge: 'ACTIVE', icon: 'chart', actionLabel: 'Open' },
          { title: 'Auto Calculator', subtitle: 'Totals, PAYE, or profit margin', priceOrMeta: 'Zero Error', badge: 'AUTO', icon: 'calc', actionLabel: 'Run' },
          { title: 'PDF Slips & Sheets', subtitle: 'Generate clean branded PDFs', priceOrMeta: '1-Click PDF', badge: 'EXPORT', icon: 'file', actionLabel: 'Export' },
          { title: 'Staff Access Rules', subtitle: 'Lock sensitive edits to owner', priceOrMeta: 'Audit Trail', badge: 'SECURE', icon: 'shield', actionLabel: 'Manage' },
        ],
        primaryCtaLabel: 'Open Operations Desk',
        mobileScreen: {
          title: 'OWNER SUMMARY VIEW',
          statusLeft: 'Daily Report',
          statusRight: 'Synced',
          headline: 'Today Operations Snapshot',
          rows: [
            { label: 'Records Logged', value: '48 Entries Today', active: true },
            { label: 'Pending Approvals', value: '3 Waiting' },
            { label: 'Branch Sync', value: 'All Devices Online' },
            { label: 'Daily Summary', value: 'Ready to Export' },
          ],
          footerStatus: 'Owner sees live totals on phone while staff work on laptops',
        },
        systemCards: [
          {
            title: 'OWNER APPROVAL GATE',
            description: 'Approve expenses, stock adjustments, or payout batches from your phone.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Reject'],
          },
          {
            title: 'SETTLEMENT & BILLING',
            description: 'Connect Paystack checkout or log verified manual bank transfers.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'AUDIT TRAIL & EXPORTS',
            description: 'Every edit is stamped with staff name and time, exportable anytime.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Branded PDF Sheets', 'Excel / CSV Backup', 'Staff Role Permissions'],
          },
        ],
      };

    case 'events_travel':
      return {
        archetype: 'service_booking',
        palette: 'crimson_slate',
        tagline: 'Online Ticketing & Instant Digital Passes',
        brandSubtitle: 'EVENTS, TICKETING & BOOKING SYSTEM',
        statusBadge: 'Booking Open',
        pillars: [
          { title: 'Instant Passes', subtitle: 'Unique Pass Code on Phone', tone: 'primary' },
          { title: 'Fast Check-In', subtitle: 'Verify Guests in 2 Seconds', tone: 'accent' },
          { title: 'Easy Booking', subtitle: 'Fast Confirm & WhatsApp Pass', tone: 'green' },
        ],
        sidebarItems: ['Upcoming', 'Tickets & Plans', 'My Pass', 'Schedule', 'Admin Check-In'],
        topActionLabel: 'Reserve Seat',
        heroHeadline: (b, city) =>
          `Reserve Seats & Packages on ${b}${city ? ` in ${city}` : ''} With Instant Passes`,
        heroTags: ['Digital Pass Code', 'Instant Confirmation', 'Fast Gate Check-In'],
        modeLabel: 'Tickets & Packages',
        modeTabs: ['Featured', 'VIP Access', 'Group Plans', 'Schedule'],
        subFilters: ['Available Now', 'Early Bird'],
        tiles: [
          { title: 'Standard Pass', subtitle: 'Full access + digital entry code', priceOrMeta: '₦5,000', badge: 'OPEN', icon: 'calendar', actionLabel: 'Book' },
          { title: 'VIP Experience', subtitle: 'Front seating & priority entry', priceOrMeta: '₦20,000', badge: 'POPULAR', icon: 'bolt', actionLabel: 'Book' },
          { title: 'Group / Table Plan', subtitle: 'Reserved seats for 5 guests', priceOrMeta: '₦75,000', badge: 'GROUP', icon: 'users', actionLabel: 'Reserve' },
          { title: 'Custom Package', subtitle: 'Request tailored travel or hall slot', priceOrMeta: 'Flexible', badge: 'DIRECT', icon: 'globe', actionLabel: 'Request' },
        ],
        primaryCtaLabel: 'Reserve & Get Pass',
        mobileScreen: {
          title: 'DIGITAL ENTRY PASS',
          statusLeft: 'Verified Guest',
          statusRight: 'Valid',
          headline: 'Confirmed Booking Pass',
          rows: [
            { label: 'Pass Tier', value: 'VIP Access (x2)', active: true },
            { label: 'Pass Code', value: 'ALX-8842' },
            { label: 'Delivery', value: 'Sent on WhatsApp' },
            { label: 'Gate Status', value: 'Ready to Scan' },
          ],
          footerStatus: 'Guest passes verify instantly at your Admin Check-In desk',
        },
        systemCards: [
          {
            title: 'BOOKING & SEAT CONTROL',
            description: 'Confirm reservations, cap seat counts, and check guests in live.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Confirm Pass', 'Cancel'],
          },
          {
            title: 'TICKET PAYMENTS',
            description: 'Accept instant Paystack payments or confirm bank transfer proofs.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'GUEST ALERTS & TALLY',
            description: 'Send WhatsApp pass codes and track real-time attendance counts.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Unique Entry Codes', 'WhatsApp Pass Delivery', 'Live Attendance Tally'],
          },
        ],
      };

    case 'beauty_services':
      return {
        archetype: 'service_booking',
        palette: 'crimson_slate',
        tagline: 'Fast Service Booking & Slot Manager',
        brandSubtitle: 'SERVICE BOOKING & CLIENT SCHEDULER',
        statusBadge: 'Booking Open',
        pillars: [
          { title: '1-Minute Booking', subtitle: 'Pick Service, Date & Time', tone: 'primary' },
          { title: 'Zero No-Shows', subtitle: 'WhatsApp Alerts & Reminders', tone: 'accent' },
          { title: 'Owner Schedule', subtitle: 'Manage Bookings on Your Phone', tone: 'green' },
        ],
        sidebarItems: ['Services', 'Book Slot', 'Pricing', 'Gallery', 'Owner Desk'],
        topActionLabel: 'Book Now',
        heroHeadline: (b, city) =>
          `Book ${b}${city ? ` in ${city}` : ''} Online — Pick Your Service & Time Slot Fast`,
        heroTags: ['Mobile Friendly', 'Instant Confirmation', 'Clear Pricing'],
        modeLabel: 'Popular Services',
        modeTabs: ['All Services', 'Express', 'Home Service', 'Packages'],
        subFilters: ['Open Today', 'Instant Confirm'],
        tiles: [
          { title: 'Standard Session', subtitle: 'Full professional care & finish', priceOrMeta: '₦12,000', badge: 'POPULAR', icon: 'heart', actionLabel: 'Book' },
          { title: 'VIP Full Package', subtitle: 'Complete premium treatment', priceOrMeta: '₦28,000', badge: 'BEST VALUE', icon: 'bolt', actionLabel: 'Book' },
          { title: 'Home / Pickup Call', subtitle: 'Doorstep convenience on schedule', priceOrMeta: '₦18,000', badge: 'DOORSTEP', icon: 'home', actionLabel: 'Book' },
          { title: 'Custom Request', subtitle: 'Share exact specs or measurements', priceOrMeta: 'Custom', badge: 'DIRECT', icon: 'calendar', actionLabel: 'Request' },
        ],
        primaryCtaLabel: 'Confirm Booking Slot',
        mobileScreen: {
          title: 'BOOKING CONFIRMATION',
          statusLeft: 'Pick Date & Time',
          statusRight: 'Open',
          headline: 'Saturday, 2:00 PM',
          rows: [
            { label: 'Service Selected', value: 'VIP Full Package', active: true },
            { label: 'Appointment Slot', value: 'Sat · 2:00 PM' },
            { label: 'Reminder Alert', value: 'WhatsApp (2 hrs before)' },
            { label: 'Booking Status', value: 'Confirmed Live' },
          ],
          footerStatus: 'Bookings sync straight to your phone calendar & WhatsApp',
        },
        systemCards: [
          {
            title: 'SCHEDULE APPROVAL',
            description: 'Accept bookings, block busy hours, or reschedule clients in one tap.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Confirm Slot', 'Reschedule'],
          },
          {
            title: 'DEPOSITS & CHECKOUT',
            description: 'Accept upfront booking deposits via Paystack or bank transfer.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'CLIENT RECORDS & ALERTS',
            description: 'Save client preferences, measurements, and send automatic reminders.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Auto WhatsApp Reminders', 'Saved Client Notes', 'Edit Prices Anytime'],
          },
        ],
      };

    case 'consulting_corporate':
      return {
        archetype: 'service_booking',
        palette: 'forest_emerald',
        tagline: 'Client Portal & Online Booking Website',
        brandSubtitle: 'CUSTOM WEBSITE & CLIENT BOOKING SYSTEM',
        statusBadge: 'Mobile & Web Ready',
        pillars: [
          { title: 'Fast Mobile Site', subtitle: 'Clean Design on Every Screen', tone: 'primary' },
          { title: 'Online Booking', subtitle: 'Pick Time & Confirm Instantly', tone: 'accent' },
          { title: 'Admin Dashboard', subtitle: 'Manage Clients & Slots Live', tone: 'green' },
        ],
        sidebarItems: ['Home', 'Services', 'Book Slot', 'Pricing', 'About', 'Admin'],
        topActionLabel: 'Book Session',
        heroHeadline: (b, city) =>
          `${b}${city ? ` (${city})` : ''} — Book Online & Get Confirmed In Under 60 Seconds`,
        heroTags: ['Mobile Friendly', 'Instant Confirmation', 'Direct Admin Sync'],
        modeLabel: 'Services & Consultation Options',
        modeTabs: ['All Services', 'Online Session', 'In-Person', 'Packages'],
        subFilters: ['Available Today', 'Instant Confirm'],
        tiles: [
          { title: 'Strategy Session', subtitle: 'Focused 1-on-1 advisory call', priceOrMeta: '₦25,000', badge: 'POPULAR', icon: 'calendar', actionLabel: 'Book' },
          { title: 'Full Project Review', subtitle: 'Detailed audit and written plan', priceOrMeta: '₦60,000', badge: 'COMPLETE', icon: 'file', actionLabel: 'Book' },
          { title: 'Team / Group Session', subtitle: 'Guided workshop for your team', priceOrMeta: '₦90,000', badge: 'TEAMS', icon: 'users', actionLabel: 'Book' },
          { title: 'Custom Enquiry', subtitle: 'Send details for a tailored quote', priceOrMeta: 'Direct', badge: 'OPEN', icon: 'globe', actionLabel: 'Request' },
        ],
        primaryCtaLabel: 'Confirm Booking',
        mobileScreen: {
          title: 'MOBILE BOOKING SCREEN',
          statusLeft: 'Pick Date & Time',
          statusRight: 'Open',
          headline: 'Thursday, 11:00 AM',
          rows: [
            { label: 'Selected Service', value: 'Strategy Session', active: true },
            { label: 'Date & Time Slot', value: 'Thu · 11:00 AM' },
            { label: 'Confirmation', value: 'Instant WhatsApp' },
            { label: 'Client Record', value: 'Saved to Admin' },
          ],
          footerStatus: 'Bookings sync instantly to your Admin Calendar & WhatsApp',
        },
        systemCards: [
          {
            title: 'BOOKING APPROVAL DESK',
            description: 'Confirm incoming bookings, block busy dates, or reschedule fast.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Confirm Slot', 'Reschedule'],
          },
          {
            title: 'UPFRONT PAYMENT',
            description: 'Accept online Paystack cards or bank transfers with instant receipts.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'CLIENT & RECORD MANAGER',
            description: 'Keep every booking, client note, and WhatsApp reminder organized.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Auto WhatsApp Reminders', 'Client History Ledger', 'Edit Services Anytime'],
          },
        ],
      };

    case 'universal_custom':
    default:
      return {
        archetype: 'service_booking',
        palette: 'forest_emerald',
        tagline: 'Custom Digital Platform & Admin System',
        brandSubtitle: 'CUSTOM PLATFORM & ADMIN SYSTEM',
        statusBadge: 'System Live',
        pillars: [
          { title: 'Built Around Your Idea', subtitle: 'Clean Screens on Every Device', tone: 'primary' },
          { title: 'Live Request Flow', subtitle: 'Simple Actions & Status Updates', tone: 'accent' },
          { title: 'Full Admin Control', subtitle: 'Approve, Track & Manage Live', tone: 'green' },
        ],
        sidebarItems: ['Home Hub', 'Main Actions', 'Live Tracker', 'Records', 'Admin Desk'],
        topActionLabel: 'Get Started',
        heroHeadline: (b, city) =>
          `${b}${city ? ` (${city})` : ''} — Fast, Clean Platform Built for Your Users & Admin`,
        heroTags: ['Mobile Ready', 'Live Cloud Sync', 'Full Owner Control'],
        modeLabel: 'Core Platform Modules',
        modeTabs: ['User Hub', 'Requests', 'Live Status', 'Records'],
        subFilters: ['Active', 'All Items'],
        tiles: [
          { title: 'Main User Flow', subtitle: 'Fast guided experience for users', priceOrMeta: 'Core Screen', badge: 'PRIMARY', icon: 'grid', actionLabel: 'Open' },
          { title: 'Submit & Track', subtitle: 'Send requests and follow status', priceOrMeta: 'Real-Time', badge: 'LIVE', icon: 'bolt', actionLabel: 'Start' },
          { title: 'Saved Records', subtitle: 'Organized history always backed up', priceOrMeta: 'Cloud Safe', badge: 'HISTORY', icon: 'file', actionLabel: 'View' },
          { title: 'Alerts & Support', subtitle: 'Instant updates via WhatsApp', priceOrMeta: 'Direct', badge: 'ALERTS', icon: 'users', actionLabel: 'Open' },
        ],
        primaryCtaLabel: 'Open Main User Flow',
        mobileScreen: {
          title: 'LIVE MOBILE VIEW',
          statusLeft: 'User Activity',
          statusRight: 'Synced',
          headline: 'Live Status Overview',
          rows: [
            { label: 'User Request', value: 'Submitted Live', active: true },
            { label: 'Current Status', value: 'In Progress' },
            { label: 'Owner Notification', value: 'WhatsApp Sent' },
            { label: 'Cloud Record', value: 'Saved Safely' },
          ],
          footerStatus: 'Everything stays synced between users and your Admin Panel',
        },
        systemCards: [
          {
            title: 'ADMIN APPROVAL GATE',
            description: 'Review incoming items, approve requests, and stay in full control.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Hold'],
          },
          {
            title: 'PAYMENTS & ACCESS',
            description: 'Support online Paystack checkout or manual bank transfer verification.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'RECORDS & INSTANT ALERTS',
            description: 'Automatic notifications, permanent logs, and staff role controls.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Instant WhatsApp Alerts', 'Cloud Backup Ledger', 'Staff Role Controls'],
          },
        ],
      };
  }
}

export function buildInstantBlueprint(params: {
  spec: ExtractedSpec;
  projectType: ProjectType;
  history?: Array<{ role: string; content: string }>;
}): PreviewBlueprint {
  const { spec, projectType, history = [] } = params;
  const signals = extractClientSignals(history, '', spec, projectType);
  const seed = getDomainBlueprintSeed(signals.domain);

  const brand = (
    (spec.businessName && isLikelyBrandNameCandidate(spec.businessName) ? spec.businessName : '') ||
    signals.brandName ||
    deriveWorkingName(signals.domain, signals.coreIdea, projectType)
  ).trim();

  const brandUpper = trimUpperTag(brand, 28);
  const domainHost = makeDomainSlug(brand);

  // Pure Mobile App ALWAYS uses Dual-iPhone mobile_app_suite;
  // Pure Website NEVER gets forced into Dual-iPhone mobile_app_suite!
  let archetype: BlueprintArchetype = seed.archetype;
  if (projectType === 'mobile_app') {
    archetype = 'mobile_app_suite';
  } else if (projectType === 'website' && archetype === 'mobile_app_suite') {
    archetype = signals.domain === 'lending_fintech' ? 'workspace_portal' : 'service_booking';
  }

  // Deep clone mutable structures from seed
  const pillars: BlueprintPillar[] = seed.pillars.map((p) => ({ ...p }));
  const heroTags = [...seed.heroTags];
  const sidebarItems = [...seed.sidebarItems];
  const systemCards: BlueprintSystemCard[] = seed.systemCards.map((c) => ({
    ...c,
    items: [...c.items],
  }));
  let topActionLabel = seed.topActionLabel;
  let primaryCtaLabel = seed.primaryCtaLabel;
  const mobileScreen = {
    ...seed.mobileScreen,
    statusLeft: signals.city
      ? `${seed.mobileScreen.statusLeft} · ${signals.city}`
      : seed.mobileScreen.statusLeft,
    rows: seed.mobileScreen.rows.map((r) => ({ ...r })),
  };

  // 1. Dynamic Device Preference Injection
  const deviceStatValue =
    signals.devicePref === 'phones_only'
      ? 'Android & iPhone'
      : signals.devicePref === 'laptops_only'
      ? 'Laptops & PCs'
      : signals.devicePref === 'phones_and_laptops'
      ? 'Phones & Laptops'
      : projectType === 'mobile_app'
      ? 'Android & iOS'
      : 'Phones & Laptops';

  if (signals.devicePref === 'phones_only') {
    pillars[0] = { ...pillars[0], subtitle: 'Built First for Android & iPhone' };
  } else if (signals.devicePref === 'laptops_only') {
    pillars[0] = { ...pillars[0], subtitle: 'Built for Laptops & Lab PCs' };
  }

  // 2. Dynamic Payment Preference Injection (strictly target the payment dual_tiles card — NEVER overwrite approve_reject!)
  const paymentCardIdx = systemCards.findIndex(
    (c) =>
      c.kind !== 'approve_reject' &&
      /\b(payment|payments|checkout|transfer|transfers|pin|billing|ticket|deposit|repayment|giving|settlement)\b/i.test(
        c.title
      )
  );
  const targetPayIdx = paymentCardIdx >= 0 ? paymentCardIdx : 1;

  if (signals.paymentPref === 'no_payment') {
    for (let i = 0; i < pillars.length; i += 1) {
      if (/\b(pay|paystack|checkout|transfer|pin|payment|dual\s+access)\b/i.test(`${pillars[i].title} ${pillars[i].subtitle}`)) {
        pillars[i] = {
          title: 'Direct Access',
          subtitle: 'Simple Sign-In & Instant Alerts',
          tone: pillars[i].tone,
        };
      }
    }
    for (let i = 0; i < heroTags.length; i += 1) {
      if (/\b(paystack|pay|checkout|receipt)\b/i.test(heroTags[i])) {
        heroTags[i] = 'Instant WhatsApp Alert';
      }
    }
    for (let i = 0; i < sidebarItems.length; i += 1) {
      if (/receipt/i.test(sidebarItems[i])) {
        sidebarItems[i] = 'My Visits';
      }
    }
    if (/pin|cart/i.test(topActionLabel)) {
      topActionLabel = signals.domain === 'cbt_school' ? 'Start Practice' : 'New Request';
    }
    if (/checkout|pay/i.test(primaryCtaLabel)) {
      primaryCtaLabel = 'Submit Request';
    }
    if (/payment/i.test(mobileScreen.headline)) {
      mobileScreen.headline = 'Account Activity Summary';
    }
    systemCards[targetPayIdx] = {
      title: 'USER ACCESS & ACCOUNTS',
      description: 'Simple phone/email sign-in with role permissions, no payment setup needed.',
      kind: 'dual_tiles',
      accent: systemCards[targetPayIdx].accent,
      items: ['User Sign-In', 'Staff Permissions'],
    };
  } else if (signals.paymentPref === 'bank_transfer') {
    for (let i = 0; i < pillars.length; i += 1) {
      if (/paystack/i.test(`${pillars[i].title} ${pillars[i].subtitle}`)) {
        pillars[i] = {
          ...pillars[i],
          subtitle: pillars[i].subtitle.replace(/Paystack\s*,?\s*/gi, 'Bank Transfer · '),
        };
      }
    }
    for (let i = 0; i < heroTags.length; i += 1) {
      if (/paystack/i.test(heroTags[i])) {
        heroTags[i] = 'Bank Transfer Verified';
      }
    }
    systemCards[targetPayIdx] = {
      ...systemCards[targetPayIdx],
      title: 'BANK TRANSFER VERIFICATION',
      description: 'Customers send direct transfers and upload receipts for fast confirmation.',
      kind: 'dual_tiles',
      items: ['Upload Receipt', 'Confirm Transfer'],
    };
  } else if (signals.paymentPref === 'online_paystack') {
    systemCards[targetPayIdx] = {
      ...systemCards[targetPayIdx],
      title: 'ONLINE PAYSTACK CHECKOUT',
      description: 'Collect instant card and transfer payments online with automatic receipts.',
      kind: 'dual_tiles',
      items: ['Paystack Online', 'Instant Receipt'],
    };
  } else if (signals.paymentPref === 'pins_only') {
    for (let i = 0; i < pillars.length; i += 1) {
      if (/paystack|dual\s+access/i.test(`${pillars[i].title} ${pillars[i].subtitle}`)) {
        pillars[i] = {
          title: 'Offline PIN Access',
          subtitle: 'Printed School Scratch PINs',
          tone: pillars[i].tone,
        };
      }
    }
    systemCards[targetPayIdx] = {
      ...systemCards[targetPayIdx],
      title: 'OFFLINE PIN ACTIVATION',
      description: 'Generate and print batch access PIN cards for zero-internet activation.',
      kind: 'action_button',
      items: ['+ Generate Batch PINs'],
    };
  }

  // 3. Inject detected custom features into checklist card on universal_custom
  if (signals.domain === 'universal_custom' && signals.detectedFeatures.length > 0) {
    const checkCard = systemCards.find((c) => c.kind === 'checklist');
    if (checkCard) {
      checkCard.items = Array.from(new Set([...signals.detectedFeatures, ...checkCard.items])).slice(0, 3);
    }
  }

  const heroHeadline = seed.heroHeadline(brand, signals.city, signals.coreIdea);

  const architecture: BlueprintArchitecture = {
    archetype,
    palette: seed.palette,
    brandSubtitle: seed.brandSubtitle,
    blueprintTag: `${brandUpper} · SYSTEM BLUEPRINT`,
    domainOrWindowTitle: archetype === 'mobile_app_suite' ? `${brand} App` : domainHost,
    pillars,
    sidebarItems,
    topActionLabel,
    heroHeadline,
    heroTags,
    modeLabel: seed.modeLabel,
    modeTabs: [...seed.modeTabs],
    subFilters: [...seed.subFilters],
    tiles: seed.tiles.map((t) => ({ ...t })),
    primaryCtaLabel,
    mobileScreen,
    systemCards,
  };

  const views: PreviewBlueprintView[] = [
    {
      id: 'main',
      label: architecture.modeTabs[0] || 'Main View',
      headline: architecture.modeLabel,
      description: heroHeadline,
      items: architecture.tiles.slice(0, 3).map((t) => ({
        title: t.title,
        subtitle: t.subtitle || t.priceOrMeta || 'Included',
        badge: t.badge || t.priceOrMeta || 'Live',
        actionLabel: t.actionLabel || 'Open',
      })),
    },
    {
      id: 'mobile',
      label: 'Mobile',
      headline: mobileScreen.headline,
      description: mobileScreen.footerStatus,
      items: mobileScreen.rows.slice(0, 3).map((r) => ({
        title: r.label,
        subtitle: r.value || 'Synced live',
        badge: mobileScreen.statusRight,
        actionLabel: 'View',
      })),
    },
    {
      id: 'admin',
      label: 'Admin',
      headline: 'Backend Systems',
      description: 'Admin controls and alerts connected behind the scenes.',
      items: systemCards.slice(0, 3).map((c) => ({
        title: c.title,
        subtitle: c.description,
        badge: 'Connected',
        actionLabel: c.items[0] || 'Manage',
      })),
    },
  ];

  const accentColor: PreviewBlueprint['accentColor'] =
    seed.palette === 'navy_gold' || seed.palette === 'royal_amber'
      ? 'blue'
      : seed.palette === 'orange_charcoal'
      ? 'amber'
      : seed.palette === 'crimson_slate'
      ? 'rose'
      : 'emerald';

  return {
    __type: 'aliax_preview_blueprint_v1',
    brandName: brand,
    tagline: seed.tagline,
    accentColor,
    surfaceTheme: 'light',
    statusBadge: seed.statusBadge,
    scopeGuarantee: spec.scopeAssuranceBadge || DOMAIN_META[signals.domain].scopeAssurance,
    heroMetric: {
      label: pillars[0].title,
      value: architecture.tiles[0]?.priceOrMeta || 'Live System',
      delta: pillars[0].subtitle,
    },
    quickStats: [
      { label: 'Devices', value: deviceStatValue },
      { label: 'Admin', value: 'Full Control' },
    ],
    views,
    primaryActionLabel: 'Proceed to Development',
    architecture,
  };
}
