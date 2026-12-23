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

export type InstantSubVariant =
  | 'default'
  | 'school_portal'
  | 'training_driving'
  | 'pharmacy_orders'
  | 'vet_clinic'
  | 'dental_eye'
  | 'hotel_shortlet'
  | 'estate_gate'
  | 'mosque_islamic'
  | 'secular_org'
  | 'ajo_thrift'
  | 'agro_factory_fuel'
  | 'pos_fx_finance'
  | 'laundry_clean'
  | 'auto_mechanic'
  | 'tailor_fashion'
  | 'artisan_trade'
  | 'custom_agro_factory'
  | 'custom_wholesale_b2b'
  | 'custom_community_match';

export interface ClientSignals {
  domain: InstantDomainId;
  subVariant: InstantSubVariant;
  city: string;
  brandName: string;
  userDeclinedName: boolean;
  invalidNameAttempt: boolean;
  isUltraVague: boolean;
  askedPricingOnTurn1: boolean;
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

// Ordered strictly from specific cities/suburbs/hubs -> broader parent states so
// "Warri, Delta" returns "Warri" (not "Asaba") and "Umuahia, Abia" returns "Umuahia" (not "Aba").
const NIGERIAN_CITIES: Array<{ pattern: RegExp; label: string }> = [
  // Specific Lagos & Abuja hubs/suburbs
  { pattern: /\bvictoria\s+island\b|\bv\.?i\.?\b(?=\s|$|,|\.)/i, label: 'Victoria Island' },
  { pattern: /\bcomputer\s+village\b/i, label: 'Computer Village' },
  { pattern: /\balaba(?:\s+international|\s+market)?\b/i, label: 'Alaba' },
  { pattern: /\bgbagada\b/i, label: 'Gbagada' },
  { pattern: /\bfestac\b/i, label: 'Festac' },
  { pattern: /\blekki\b|\bikeja\b|\bsurulere\b|\byaba\b|\bikoyi\b|\bajah\b|\bikorodu\b/i, label: 'Lagos' },
  { pattern: /\bport\s*harcourt\b|\bphc\b/i, label: 'Port Harcourt' },
  // Specific major Nigerian cities & commercial towns (before parent state fallbacks)
  { pattern: /\bwarri\b/i, label: 'Warri' },
  { pattern: /\basaba\b/i, label: 'Asaba' },
  { pattern: /\bumuahia\b/i, label: 'Umuahia' },
  { pattern: /\baba\b/i, label: 'Aba' },
  { pattern: /\bawka\b/i, label: 'Awka' },
  { pattern: /\bonitsha\b/i, label: 'Onitsha' },
  { pattern: /\bnnewi\b/i, label: 'Nnewi' },
  { pattern: /\bnsukka\b/i, label: 'Nsukka' },
  { pattern: /\benugu\b/i, label: 'Enugu' },
  { pattern: /\bogbomoso\b/i, label: 'Ogbomoso' },
  { pattern: /\bibadan\b/i, label: 'Ibadan' },
  { pattern: /\bkano\b/i, label: 'Kano' },
  { pattern: /\bowerri\b/i, label: 'Owerri' },
  { pattern: /\bbenin(?:\s+city)?\b/i, label: 'Benin City' },
  { pattern: /\bcalabar\b/i, label: 'Calabar' },
  { pattern: /\buyo\b/i, label: 'Uyo' },
  { pattern: /\bzaria\b/i, label: 'Zaria' },
  { pattern: /\bkaduna\b/i, label: 'Kaduna' },
  { pattern: /\babeokuta\b/i, label: 'Abeokuta' },
  { pattern: /\bakure\b/i, label: 'Akure' },
  { pattern: /\bilorin\b/i, label: 'Ilorin' },
  { pattern: /\bjos\b/i, label: 'Jos' },
  { pattern: /\bmakurdi\b/i, label: 'Makurdi' },
  { pattern: /\bosogbo\b/i, label: 'Osogbo' },
  { pattern: /\bado[\s-]?ekiti\b/i, label: 'Ado-Ekiti' },
  { pattern: /\babakaliki\b/i, label: 'Abakaliki' },
  { pattern: /\byenagoa\b/i, label: 'Yenagoa' },
  { pattern: /\blokoja\b/i, label: 'Lokoja' },
  { pattern: /\blafia\b/i, label: 'Lafia' },
  { pattern: /\bmaiduguri\b/i, label: 'Maiduguri' },
  { pattern: /\bsokoto\b/i, label: 'Sokoto' },
  { pattern: /\bminna\b/i, label: 'Minna' },
  { pattern: /\byola\b/i, label: 'Yola' },
  { pattern: /\bjalingo\b/i, label: 'Jalingo' },
  { pattern: /\bdutse\b/i, label: 'Dutse' },
  { pattern: /\bgusau\b/i, label: 'Gusau' },
  { pattern: /\bbirnin\s+kebbi\b/i, label: 'Birnin Kebbi' },
  { pattern: /\bdamaturu\b/i, label: 'Damaturu' },
  { pattern: /\bbauchi\b/i, label: 'Bauchi' },
  { pattern: /\bgombe\b/i, label: 'Gombe' },
  { pattern: /\bkatsina\b/i, label: 'Katsina' },
  // Broad state & FCT fallbacks (all 36 states + FCT covered)
  { pattern: /\blagos\b/i, label: 'Lagos' },
  { pattern: /\babuja\b|\bwuse\b|\bgarki\b|\bmaitama\b|\bgwarinpa\b|\blugbe\b|\bjabi\b|\bfct\b/i, label: 'Abuja' },
  { pattern: /\banambra\b/i, label: 'Anambra' },
  { pattern: /\brivers\b/i, label: 'Rivers' },
  { pattern: /\bdelta\b/i, label: 'Delta' },
  { pattern: /\babia\b/i, label: 'Abia' },
  { pattern: /\bimo\b/i, label: 'Imo' },
  { pattern: /\bedo\b/i, label: 'Edo' },
  { pattern: /\boyo\b/i, label: 'Oyo' },
  { pattern: /\bogun\b/i, label: 'Ogun' },
  { pattern: /\bondo\b/i, label: 'Ondo' },
  { pattern: /\bkwara\b/i, label: 'Kwara' },
  { pattern: /\bplateau\b/i, label: 'Plateau' },
  { pattern: /\bbenue\b/i, label: 'Benue' },
  { pattern: /\bosun\b/i, label: 'Osun' },
  { pattern: /\bekiti\b/i, label: 'Ekiti' },
  { pattern: /\bebonyi\b/i, label: 'Ebonyi' },
  { pattern: /\bbayelsa\b/i, label: 'Bayelsa' },
  { pattern: /\bkogi\b/i, label: 'Kogi' },
  { pattern: /\bnasarawa\b/i, label: 'Nasarawa' },
  { pattern: /\bcross\s+river\b/i, label: 'Cross River' },
  { pattern: /\bakwa\s+ibom\b/i, label: 'Akwa Ibom' },
  { pattern: /\badamawa\b/i, label: 'Adamawa' },
  { pattern: /\bborno\b/i, label: 'Borno' },
  { pattern: /\bjigawa\b/i, label: 'Jigawa' },
  { pattern: /\bkebbi\b/i, label: 'Kebbi' },
  { pattern: /\bniger\s+state\b|\b(?:in|around|across|from)\s+niger\b(?!ia)/i, label: 'Niger State' },
  { pattern: /\btaraba\b/i, label: 'Taraba' },
  { pattern: /\byobe\b/i, label: 'Yobe' },
  { pattern: /\bzamfara\b/i, label: 'Zamfara' },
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
      /\bsalary\s+advance\b|\bbnpl\b|\bbuy\s+now\s+pay\s+later\b/i,
      /\binvestment\s+club\b/i,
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
      /\bscho?ol\s+(portal|app|website|system|exam|management|fee)/i,
      /\bsecondary\s+scho?ol\b/i,
      /\bprimary\s+scho?ol\b/i,
      /\bnursery\b/i,
      /\bdriving\s+scho?ol\b|\bcoding\s+bootcamp\b|\bmusic\s+scho?ol\b|\btutorial\s+academy\b/i,
      /\buniversity\s+(?:gpa|transcript|portal)\b/i,
    ],
    medium: [/\bscho?ol\b/i, /\bexam/i, /\bstudent/i, /\bteacher/i, /\bacademy\b/i, /\bclassroom\b/i, /\bgrade/i, /\btuition\b/i],
  },
  {
    id: 'food_restaurant',
    strong: [
      /\brestau?rant\b|\bresturant\b/i,
      /\bfood\s+(order|delivery|app|store|website|business)/i,
      /\bjollof\b/i,
      /\bpepp?er?\s*soup\b|\bpepa\s*soup\b/i,
      /\bcatering\b/i,
      /\bshawarma\b/i,
      /\bsmall\s+chops\b|\bpastr(?:y|ies)\b/i,
      /\beatery\b/i,
      /\bbukk?a\b|\bmama\s+put\b/i,
      /\bbakery\b|\bcustom\s+cakes?\b/i,
      /\bkitchen\b/i,
      /\bmeal\s+(order|delivery|prep)/i,
      /\bgrocer/i,
    ],
    medium: [/\bfood\b/i, /\bmeals?\b/i, /\bmenu\b/i, /\bsoup\b/i, /\bcakes?\b/i, /\bpizza\b/i, /\bdrinks?\b/i, /\bchef\b/i, /\bsnacks?\b/i, /\bgrill\b/i],
  },
  {
    id: 'ecommerce_market',
    strong: [
      /\bonlin?e?\s+(?:stor?e?|shop|market)\s+sell?ing\b/i,
      /\bmarketplace\b/i,
      /\be-?commer[cs]e?\b/i,
      /\bonlin?e?\s+(?:stor?e?|shop|market)\b/i,
      /\bbuy\s+and\s+sell\b/i,
      /\bclassifieds?\b/i,
      /\bmulti[\s-]?vendor\b|\bvendors?\b/i,
      /\bboutique\b/i,
      /\bbookshop\b|\btextbooks?\b|\bstationery\b/i,
      /\bcar\s+(sales?|dealer)/i,
      /\btokunbo\s+cars?\b/i,
      /\bphone\s+(store|shop|sales|swap)/i,
      /\bspare\s+parts?\b/i,
      /\baso[\s-]?ebi\b|\bokrika\b|\bbone\s+straight\b/i,
      /\bmini[\s-]?import(?:ation)?\b|\b1688\b/i,
      /\b(?:nurse\s+)?scrubs\b|\blab\s+coats?\b|\bhospital\s+uniforms?\b|\bschool\s+uniforms?\b/i,
      /\bsell?ing\s+[a-z0-9\s,&]{2,36}(?:clothes|shoes|bags|wigs|hair|phones|cars|uniforms|coats|scrubs|items|products|goods|fabric)\b/i,
    ],
    medium: [
      /\bshop\b/i,
      /\bstor?e?\b/i,
      /\bsell?(?:ing)?\b/i,
      /\bproducts?\b/i,
      /\bfashio?n\b/i,
      /\bclothes?\b/i,
      /\bsneakers?\b|\bshoes?\b/i,
      /\bwigs?\b/i,
      /\bgadgets?\b|\belectronics?\b/i,
      /\bperfume\b|\bcosmetics?\b|\bjewelry\b|\bskincare\b/i,
      /\bcart\b/i,
      /\bwholesale\b/i,
      /\buniforms?\b/i,
      /\bthrift\b/i,
    ],
  },
  {
    id: 'real_estate',
    strong: [
      /\breal\s+estat?e?\b/i,
      /\bshortlet/i,
      /\bpropert(?:y|ies)\b/i,
      /\bhouse\s+(rent|agent|listing|sale)/i,
      /\bapartment/i,
      /\bduplex\b/i,
      /\bhotel\b|\bguest\s*house\b/i,
      /\blodge\b/i,
      /\bhostel\b/i,
      /\bland\s+(sale|listing|estate|bank)/i,
      /\bplot\s+payment\b/i,
    ],
    medium: [/\bestate\b/i, /\brent(al|ing)?\b/i, /\brooms?\b/i, /\baccommodation\b/i, /\btenant/i, /\blandlord\b/i, /\blease\b/i, /\binspection\b/i, /\bsuites?\b/i],
  },
  {
    id: 'clinic_health',
    strong: [
      /\bhospi?tal\s*(?:website|app|portal|booking|system)?\b|\bhosptal\b/i,
      /\bcli?ni?c\b|\bclinc\b/i,
      /\bpharm?a?cy\b|\bpharamcy\b/i,
      /\bdiagnostic\b/i,
      /\blab\s+(test|booking|result)/i,
      /\bdental\b|\bdentist\b|\boptician\b|\beye\s+clinic\b|\bfertility\b/i,
      /\bvet(?:erinary)?\b/i,
      /\bmedical\s+(center|centre|portal|app|booking)/i,
      /\bpatient\s+(portal|booking|record)/i,
      /\btelemedicine\b|\bphysio(?:therap)?/i,
    ],
    medium: [/\bdocto?r/i, /\bpatient/i, /\bhealth\b/i, /\bmedical\b/i, /\bnurse\b/i, /\bprescription\b/i, /\bdrugs?\b|\bmedicine\b/i, /\bcheckup\b/i, /\btherapy\b/i],
  },
  {
    id: 'logistics_dispatch',
    strong: [
      /\bdispat[cs]h\s+(rider|app|service|bike|logistics)/i,
      /\blogistics\b/i,
      /\bcourier\b/i,
      /\bparcel\b/i,
      /\bwaybill\b/i,
      /\bhaulage\b/i,
      /\bride[\s-]?hailing\b/i,
      /\bbus\s+ticket|\binterstate\s+bus\b|\bmotor\s+park\b/i,
      /\bairport\s+pickup\b|\bcar\s+hire\b|\brelocation\b|\bmoving\s+service\b/i,
      /\bpackage\s+(delivery|pickup|tracking)/i,
      /\bdelivery\s+(rider|app|tracking|company)/i,
      /\bokada\b|\bkeke\b/i,
    ],
    medium: [/\brider/i, /\bdispat[cs]h\b/i, /\bfleet\b/i, /\bcargo\b/i, /\bpickup\b/i, /\btruck\b/i, /\btransport\b/i, /\btaxi\b/i, /\bdriver/i],
  },
  {
    id: 'church_community',
    strong: [
      /\bchu?r?ch\b|\bchuch\b/i,
      /\bministry\b/i,
      /\bfellowship\b/i,
      /\btithe/i,
      /\bsermon/i,
      /\bparish\b/i,
      /\bmosque\b|\bmasjid\b|\bislamic\b/i,
      /\bngo\b/i,
      /\bfoundation\b/i,
      /\balumni\b|\bold\s+boys\b/i,
      /\btown\s+union\b|\bvillage\s+meeting\b|\bestate\s+residents?\b/i,
      /\bassociation\b/i,
    ],
    medium: [/\bpastor\b/i, /\boffering\b/i, /\bmembers?(hip)?\b/i, /\bcommunity\b/i, /\bdonation/i, /\bcharity\b/i, /\bunion\b/i, /\bclub\b/i],
  },
  {
    id: 'payroll_inventory',
    strong: [
      /\bpayrol+\b/i,
      /\bpaye\b/i,
      /\bpayslip/i,
      /\binven?tory\b|\binvntory\b/i,
      /\bpoint\s+of\s+sale\b|\bpos\s+(system|app|software|agent)/i,
      /\bfloat\s+track|\bbureau\s+de\s+change\b|\bfx\s+rate/i,
      /\bsupermarket\b/i,
      /\bwarehouse\b|\bcold\s*room\b/i,
      /\bbookkeeping\b|\baccounting\b/i,
      /\bfuel\s+station\b|\bpetrol\s+station\b|\bfilling\s+station\b|\bpump\s+meter\b/i,
      /\bpure\s+water\b|\bsachet\s+water\b|\bblock\s+(?:yard|industry|molding)\b/i,
      /\bpoultry\b|\bcatfish\b|\bfish\s+farm\b|\bfarm\s+egg\b|\bfeed\s+expense\b/i,
      /\bstaff\s+(attendance|salary|management)/i,
      /\bestate\s+(?:service\s+charge|levy)\b/i,
    ],
    medium: [/\bsalary\b|\bsalaries\b/i, /\bpension\b/i, /\bstoc?k\b/i, /\binvoice/i, /\bexpense/i, /\bhr\b/i, /\bemployee/i, /\bbranch\b/i, /\bfactory\b/i],
  },
  {
    id: 'events_travel',
    strong: [
      /\bevent\s+(ticket|booking|app|website|management|planner)/i,
      /\bticket(s|ing)?\b/i,
      /\btravel\s+(agency|booking|portal|app)/i,
      /\bvisa\s+(application|agency|processing)|\bjapa\b/i,
      /\bconcert\b|\bconference\b/i,
      /\bhall\s+booking\b|\bevent\s+center\b|\bevent\s+centre\b|\bmarquee\b/i,
      /\bcinema\b/i,
      /\bviewing\s+cent(?:er|re)\b/i,
      /\bleague\s+table\b/i,
      /\bseat\s+(?:reservation|booking)\b/i,
      /\bwedding\s+rsvp\b|\bdj\s+booking\b|\bmc\s+booking\b/i,
    ],
    medium: [/\bevents?\b/i, /\bwedding\b/i, /\bflight\b/i, /\btours?\b/i, /\bparty\b/i],
  },
  {
    id: 'beauty_services',
    strong: [
      /\bsaloo?n\b/i,
      /\bbarbing\b|\bbarber\b/i,
      /\bspa\b/i,
      /\bmakeup\b/i,
      /\blaundry\b|\bdry\s*clean/i,
      /\bcar\s*wash\b|\bauto\s+detail/i,
      /\btailor\b|\bagbada\b|\bsewing\b|\bmeasurement/i,
      /\bgym\b/i,
      /\bfitness\b/i,
      /\bcleaning\s+(service|company|app)/i,
      /\bartisan/i,
      /\bmechanic\b|\bauto\s+repair\b|\broadside\b|\btow\s+truck\b|\bplumber\b|\belectrician\b|\bac\s+repair\b/i,
      /\bphotography\b|\bphotographer\b|\bvideograph|\bcinematograph|\bshoot\s+booking\b/i,
      /\bprinting\s+press\b/i,
    ],
    medium: [/\bhair\b/i, /\bnails?\b/i, /\bskincare\b/i, /\brepair/i, /\bstudio\b/i, /\bhome\s+service/i, /\btrainer\b/i, /\bworkout\b/i, /\bmembership\b/i],
  },
  {
    id: 'consulting_corporate',
    strong: [
      /\bconsult(ing|ant|ation)\b/i,
      /\blaw\s+firm\b|\blawyer\b|\blegal\b/i,
      /\btax\s+firm\b|\baccounting\s+firm\b|\barchitecture\s+firm\b|\bconstruction\s+firm\b/i,
      /\bco[\s-]?working\b/i,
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

const KNOWN_ACRONYMS = new Set([
  'cbt', 'hr', 'ng', 'uk', 'us', 'ai', 'tv', 'ph', 'vi', 'id', 'pr', 'pos', 'ngo', 'vip', 'fx', 'rx', 'md', 'dj', 'mc', 'hq', 'ict', 'bnpl',
]);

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
  const sanitized = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/[<>{}=]/g, '')
    .replace(/^["'`\s]+|["'`.,!?;:\s]+$/g, '')
    .replace(/\s+/g, ' ');
  if (!sanitized) return '';
  return sanitized
    .split(' ')
    .map((w, idx) => {
      if (!w) return '';
      if (w === '&' || w === '-') return w;
      const lw = w.toLowerCase();
      if (KNOWN_ACRONYMS.has(lw)) return w.toUpperCase();
      // Preserve intentional camelCase, hyphenated/apostrophe capitals, or alphanumeric brand tokens (e.g. iPhoneFix, O'Brien, Al-Noor, e-Learn9ja, 360Fit)
      if (/[a-z][A-Z]/.test(w) || /['-][A-Z]/.test(w) || /\d[A-Za-z]|[A-Za-z]\d/.test(w)) return w;
      // Preserve short 2-3 char uppercase abbreviations (e.g. "VI", "AX", "ST")
      if (w.length <= 3 && /^[A-Z]{2,3}$/.test(w)) return w;
      if (idx > 0 && LOWERCASE_SMALL_WORDS.has(lw)) return lw;
      if (w.includes('-')) {
        return w
          .split('-')
          .map((part) => (part ? part[0].toUpperCase() + part.slice(1).toLowerCase() : ''))
          .join('-');
      }
      return w[0].toUpperCase() + w.slice(1).toLowerCase();
    })
    .filter(Boolean)
    .join(' ');
}

function protectHonorificDots(text: string): string {
  return text.replace(/\b(St|Dr|Mr|Mrs|Ms|Rev|Prof|Mt)\./gi, '$1__DOT__');
}

function restoreHonorificDots(text: string): string {
  return text.replace(/__DOT__/g, '.');
}

function stripNameLeadIn(text: string): string {
  return text
    .replace(
      /^(it is|its|it's|call it|let'?s call it|use|name it|my (?:business|brand|project|app|site|school|church|clinic|store|shop|estate|cooperative) is|our (?:business|brand|project|app|site|school|church|clinic|store|shop|estate|cooperative)(?: name)? is|the (?:school |church |company |clinic |estate |cooperative |business |brand |project )?name is|just call it)\s+/i,
      ''
    )
    .trim();
}

function extractLeadingBrandPhrase(raw: string): string {
  const protectedText = protectHonorificDots(raw.trim());
  const firstClause = protectedText
    .split(
      /\s*(?:[.!?]+(?:\s+|$)|[;]|,\s*(?:and\s+(?:the|we|i|it|they)|please|make\s+sure|include|we\s+also)\b)|\s+\b(?:please|make\s+sure|include|we\s+also|and\s+(?:the|we|i|it|they))\b/i
    )[0]
    .trim();
  return restoreHonorificDots(firstClause).replace(/^["'`\s]+|["'`.,!?;:\s]+$/g, '').trim();
}

function isLikelyBrandNameCandidate(raw: string): boolean {
  if (/[<>{}=?]/.test(raw) || /\bscript\b|https?:\/\/|@/i.test(raw)) return false;
  const cleaned = raw.replace(/^["'`\s]+|["'`.,!?;:\s]+$/g, '').replace(/\s+/g, ' ');
  if (cleaned.length < 2 || cleaned.length > 55) return false;
  // Must contain at least one alphabetic letter (blocks "🔥🔥💯", "12345", "???")
  if (!/[a-zA-Z]/.test(cleaned)) return false;
  // Block phone numbers (Nigerian or international)
  if (/\b0[789]\d{8,9}\b|\+\d{8,}/.test(cleaned)) return false;
  const lower = cleaned.toLowerCase();
  if (NON_NAME_PHRASES.has(lower)) return false;
  if (isDecliningName(lower)) return false;
  if (OPENING_PRESETS.has(lower)) return false;
  if (
    /\b(?:how\s+much|what\s+is\s+the\s+price|price|cost|quote|budget|call\s+me|whatsapp|send\s+(?:me|demo|sample)|we\s+use|abeg|please|obviously|they\s+would|yes\s+they|let\s+me|thinking|i\s+want|i\s+need|we\s+will|do\s+that|see\s+result|see\s+rsult|no\s+payment|they\s+do|we\s+have|we\s+can)\b/i.test(
      lower
    )
  ) {
    return false;
  }
  if (
    /^(?:a|an|the|for|to|in|selling|buying|helping|building|making|providing|offering|running|dealing|i want|we want|i need|we need|a website|an app|mobile app|for my|to help|people can|users can|customers can|wait|hold on|give me)\b/i.test(
      lower
    )
  ) {
    return false;
  }
  const substantiveWords = cleaned.split(/\s+/).filter((w) => w !== '&' && w !== '-');
  if (substantiveWords.length > 6) return false;
  if (/^\d+$/.test(cleaned)) return false;
  return true;
}

function trimTrailingClauseFromName(raw: string): string {
  // Split at clause boundaries, but keep short brand phrases like "Fit for Life Gym" and honorifics like "St. Jude..."
  const cityNamesPattern =
    /\b(?:in|at|around|across|for)\s+(?:lagos|abuja|awka|onitsha|enugu|ibadan|kano|asaba|owerri|benin|calabar|uyo|warri|kaduna|port\s*harcourt|lekki|ikeja|aba|umuahia|nnewi|nsukka|abeokuta|akure|ilorin|jos|makurdi|benue|rivers|delta|abia|anambra|imo|edo|ogun|oyo|ondo|kwara|plateau|nigeria|victoria\s+island|yaba|surulere|gbagada|festac|ajah|alaba|maiduguri|sokoto|minna|yola|bauchi|gombe|katsina)\b/i;

  const protectedRaw = protectHonorificDots(raw);
  const trimmed = protectedRaw
    .replace(/^(?:called|named|titled)\s+/i, '')
    .split(cityNamesPattern)[0]
    .split(
      /\b(?:where|that|which|with|so\s+that|because|please|make\s+sure|include|we\s+also|to\s+(?:help|allow|sell|book|manage|track)|for\s+(?:my|our|the|people|users|customers|students|patients|parents|businesses|clients|members|riders|buyers|sellers|doctors|teachers)|and\s+(?:i|we|it|they|the|people|users|customers))\b|[,.;!?]/i
    )[0]
    .trim();

  return restoreHonorificDots(trimmed);
}

function extractInlineBrandName(text: string): string {
  // Priority 0: Explicit rename triggers & direct inline naming ("Call it X", "Name it X", "The school name is St. Jude...")
  const explicitPatterns = [
    /\b(?:change\s+(?:the\s+)?name\s+to|rename\s+(?:it\s+)?to|actually\s+(?:call\s+it|name\s+it|use))\s+["']?([A-Za-z0-9][A-Za-z0-9&'.\- ]{1,60})/i,
    /\b(?:call\s+it|name\s+it|let'?s\s+call\s+it)\s+["']?([A-Za-z0-9][A-Za-z0-9&'.\- ]{1,60})/i,
    /\b(?:called|named|titled)\s+["']?([A-Za-z0-9][A-Za-z0-9&'.\- ]{1,60})/i,
    /\b(?:(?:church|school|company|clinic|hospital|store|shop|business|project|app|site|website|estate|cooperative|brand)\s+)?(?:name|brand)\s+is\s+(?:called\s+|named\s+)?["']?([A-Za-z0-9][A-Za-z0-9&'.\- ]{1,60})/i,
    /\bfor\s+(?:my\s+(?:business|company|shop|store|clinic|school|church|brand)\s+)?["']([A-Za-z0-9][A-Za-z0-9&'.\- ]{1,54})["']/i,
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
    /\b(?:business|company|app|site)\s+is\s+(?:called\s+|named\s+)?["']?([A-Za-z0-9][A-Za-z0-9&'.\- ]{1,40})/i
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

  const hasLoanIntent = /\bloan|lender|lending|borrow|microfinance|ajo|esusu|credit|salary\s+advance|bnpl\b/i.test(fullText);
  const hasRetailStoreIntent =
    /\bonlin?e?\s+(?:stor?e?|shop)\b|\be-?commer[cs]e?\b|\bmarketplace\b|\bsell?ing\b|\bbuy\s+and\s+sell\b|\bstor?e?\s+for\b/i.test(
      fullText
    );
  const hasAutoMechanicIntent = /\bmechanic|auto\s+repair|roadside|tow\s+truck|car\s+repair|vehicle\s+diagnostic|breakdown\s+rescue|engine\s+repair\b/i.test(
    fullText
  );
  const hasBookshopIntent = /\bbookshop\b|\btextbooks?\b|\bstationery\b|\bschool\s+uniforms?\b/i.test(fullText);
  const hasLaundryIntent = /\blaundry\b|\bdry\s*clean/i.test(fullText);
  const hasFactoryFarmFuelIntent =
    /\bpure\s+water\b|\bsachet\s+water\b|\bblock\s+(?:yard|industry|molding)\b|\bpoultry\b|\bcatfish\b|\bfish\s+farm\b|\bpetrol\b|\bfilling\s+station\b|\bfuel\s+station\b|\bcold\s*room\b/i.test(
      fullText
    );
  const hasBettingIntent = /\bbetting\s+tips?\b|\bprediction\s+(?:app|site|community)\b|\bodds?\s+tips?\b/i.test(fullText);
  const hasEstateGateIntent =
    /\bgate[\s-]?pass\b|\bvisitor\s+(?:code|pass|access|log)\b|\bsecurity\s+guards?\b|\bestate\s+(?:gate|security|residents?|access|service\s+charge)\b/i.test(
      fullText
    );
  const hasAgroTractorIntent =
    /\b(?:agro|farm(?:ers?|ing)?|tractor|cassava|harvest|crop|livestock|equipment\s+sharing)\b/i.test(fullText) &&
    !/\bloan|lender|lending|borrow|credit|interest|repayment|guarantor\b/i.test(fullText);
  const hasGymSalonIntent =
    /\b(?:gym|fitness|salon|spa)\b/i.test(fullText) &&
    !/\b(?:store|shop|sell|wigs|clothes)\b/i.test(fullText);

  for (const rule of DOMAIN_RULES) {
    let score = 0;
    for (const r of rule.strong) {
      if (r.test(fullText)) score += 3;
    }
    for (const r of rule.medium) {
      if (r.test(fullText)) score += 1;
    }

    // Cross-domain guards so every niche lands on its exact right home:
    // 1. "Loan app for parents to pay school fees" -> lending_fintech, NOT cbt_school
    if (rule.id === 'cbt_school' && hasLoanIntent && !/\bcbt|waec|neco|jamb|utme|past\s+question|exam/i.test(fullText)) {
      score = Math.max(0, score - 5);
    }
    // 2. "Bookshop selling secondary school textbooks" -> ecommerce_market, NOT cbt_school
    if (rule.id === 'cbt_school' && hasBookshopIntent) {
      score = Math.max(0, score - 6);
    }
    if (rule.id === 'ecommerce_market' && hasBookshopIntent) {
      score += 3;
    }
    // 3. "Auto mechanic diagnostic and roadside breakdown rescue" -> beauty_services (auto_mechanic), NOT clinic_health
    if (rule.id === 'clinic_health' && hasAutoMechanicIntent) {
      score = Math.max(0, score - 6);
    }
    if (rule.id === 'beauty_services' && hasAutoMechanicIntent) {
      score += 3;
    }
    // 4. "Online store selling doctor lab coats & nurse scrubs" -> ecommerce_market, NOT clinic_health
    if (
      rule.id === 'clinic_health' &&
      hasRetailStoreIntent &&
      !/\bpharm?a?cy|pharamcy|medicine|prescription|appointment|book\s+doctor|patient|checkup|clinic\s+booking|lab\s+test\b/i.test(
        fullText
      )
    ) {
      score = Math.max(0, score - 5);
    }
    // 5. "Laundry pickup & delivery app" -> beauty_services (laundry_clean), NOT logistics_dispatch
    if (rule.id === 'beauty_services' && hasLaundryIntent) {
      score += 4;
    }
    if (rule.id === 'logistics_dispatch' && hasLaundryIntent && !/\bcourier|dispatch\s+rider|waybill|parcel\b/i.test(fullText)) {
      score = Math.max(0, score - 4);
    }
    // 6. "Pure water / cement block yard / poultry / petrol station" -> payroll_inventory (agro_factory_fuel), NOT logistics_dispatch
    if (rule.id === 'payroll_inventory' && hasFactoryFarmFuelIntent) {
      score += 3;
    }
    if (rule.id === 'logistics_dispatch' && hasFactoryFarmFuelIntent) {
      score = Math.max(0, score - 4);
    }
    // 7. "Football betting tips community" -> universal_custom (community_match), NOT events_travel
    if (rule.id === 'events_travel' && hasBettingIntent) {
      score = Math.max(0, score - 4);
    }
    // 8. "clinc / hosptal / doctr appointment booking" -> clinic_health beats generic consulting_corporate
    if (
      rule.id === 'clinic_health' &&
      !hasAutoMechanicIntent &&
      /\b(?:hospi?tal|hosptal|cli?ni?c|clinc|docto?r|doctr|pharm?a?cy|pharamcy|vet(?:erinary)?)\b/i.test(fullText)
    ) {
      score += 3;
    }
    // 9. Estate gate-pass / visitor access -> real_estate (estate_gate), NOT church_community (secular_org) or payroll_inventory
    if (hasEstateGateIntent) {
      if (rule.id === 'real_estate') score += 5;
      if (rule.id === 'church_community' || rule.id === 'payroll_inventory') {
        score = Math.max(0, score - 4);
      }
    }
    // 10. Agro / tractor sharing -> NOT lending_fintech when no explicit loan/credit words
    if (rule.id === 'lending_fintech' && hasAgroTractorIntent) {
      score = Math.max(0, score - 4);
    }
    // 11. Boutique gym / fitness / salon / spa -> NOT ecommerce_market when no store/sell words
    if (rule.id === 'ecommerce_market' && hasGymSalonIntent) {
      score = Math.max(0, score - 4);
    }

    if (score > bestScore) {
      bestScore = score;
      bestId = rule.id;
    }
  }

  return bestScore >= 2 ? bestId : 'universal_custom';
}

export function detectSubVariant(domain: InstantDomainId, text: string): InstantSubVariant {
  switch (domain) {
    case 'cbt_school':
      if (/\bcbt|waec|neco|jamb|utme|past\s+question|scratch\s+pin|mock\s+exam|quiz\b/i.test(text)) {
        return 'default';
      }
      if (/\bdriving\s+scho?ol|coding\s+bootcamp|music\s+scho?ol|tutorial\s+academy|online\s+course|training\b/i.test(text)) {
        return 'training_driving';
      }
      return 'school_portal';

    case 'clinic_health':
      if (/\bvet(?:erinary)?\b|\bpet\s+(?:clinic|care|hospital|grooming|boarding)\b|\bdog\s+vaccin/i.test(text)) {
        return 'vet_clinic';
      }
      if (
        /\bpharm?a?cy\b|\bpharamcy\b|\border\s+(?:prescribed\s+)?medicine\b|\bdrug\s+delivery\b/i.test(text) &&
        !/\bhospi?tal\b|\bdoctor\s+visit\b|\blab\s+test\b/i.test(text)
      ) {
        return 'pharmacy_orders';
      }
      if (/\bdental\b|\bdentist\b|\boptician\b|\beye\s+clinic\b|\boptical\b/i.test(text)) {
        return 'dental_eye';
      }
      return 'default';

    case 'real_estate':
      if (
        /\bgate[\s-]?pass\b|\bvisitor\s+(?:code|pass|access|log)\b|\bsecurity\s+guards?\b|\bestate\s+(?:gate|security|residents?|access|service\s+charge)\b/i.test(
          text
        )
      ) {
        return 'estate_gate';
      }
      if (
        /\bhotel\b|\bshortlet|\blodge\b|\bguest\s*house\b|\bsuites?\b|\bhostel\b/i.test(text) &&
        !/\bland\s+(?:sale|estate|bank)\b|\bc\s+of\s+o\b|\bduplex\b|\bplot\b/i.test(text)
      ) {
        return 'hotel_shortlet';
      }
      return 'default';

    case 'lending_fintech':
      if (
        /\bajo\b|\besusu\b|\bthrift\b|\bcooperative\b|\bpayout\s+rotation\b|\brotation\s+cycle\b|\btreasurer\b/i.test(text) &&
        !/\bloan\s+shark|\binstant\s+loan|\bcollateral\b|\bcredit\s+score\b/i.test(text)
      ) {
        return 'ajo_thrift';
      }
      return 'default';

    case 'church_community':
      if (
        /\bgate[\s-]?pass\b|\bvisitor\s+(?:code|pass|access|log)\b|\bsecurity\s+guards?\b|\bestate\s+(?:gate|security|residents?|access|service\s+charge)\b/i.test(
          text
        )
      ) {
        return 'estate_gate';
      }
      if (/\bmosque\b|\bmasjid\b|\bislamic\b|\bjumuah\b|\bquran\b/i.test(text)) {
        return 'mosque_islamic';
      }
      if (
        !/\bchu?r?ch\b|\bchuch\b|\bparish\b|\bpastor\b|\btithe\b|\bsermon\b|\bfellowship\b|\bgospel\b|\bministry\b/i.test(
          text
        )
      ) {
        return 'secular_org';
      }
      return 'default';

    case 'payroll_inventory':
      if (/\bpos\s+agent\b|\bfloat\b|\bbureau\s+de\s+change\b|\bfx\s+rate\b|\bestate\s+(?:service\s+charge|levy)\b/i.test(text)) {
        return 'pos_fx_finance';
      }
      if (
        !/\bpayrol+\b|\bpaye\b|\bpayslip\b|\bsalary\b|\bsalaries\b|\bhr\b|\bpension\b/i.test(text)
      ) {
        return 'agro_factory_fuel';
      }
      return 'default';

    case 'beauty_services':
      if (/\bmechanic\b|\bauto\s+repair\b|\broadside\b|\btow\b|\bcar\s+repair\b|\bvehicle\s+diagnostic\b/i.test(text)) {
        return 'auto_mechanic';
      }
      if (/\blaundry\b|\bdry\s*clean|\bcleaning\s+(?:service|company|app)\b/i.test(text)) {
        return 'laundry_clean';
      }
      if (/\btailor\b|\bagbada\b|\bsewing\b|\bmeasurement/i.test(text)) {
        return 'tailor_fashion';
      }
      if (/\bplumber\b|\belectrician\b|\bac\s+repair\b|\bartisan\b|\bcarpenter\b|\bpainter\b|\bcar\s*wash\b|\bprinting\s+press\b|\bphotography\b|\bphotographer\b/i.test(text)) {
        return 'artisan_trade';
      }
      return 'default';

    case 'universal_custom':
      if (/\bfarm\b|\bcassava\b|\byam\b|\btractor\b|\bagro\b|\bharvest\b|\blivestock\b|\bcrop\b|\bfactory\b/i.test(text)) {
        return 'custom_agro_factory';
      }
      if (/\bwholesale\b|\b50kg\b|\bcarton\b|\bdistributor\b|\bimport\b|\b1688\b|\bsupplier\b|\bbulk\b|\bcold\s*room\b/i.test(text)) {
        return 'custom_wholesale_b2b';
      }
      if (
        /\bdating\b|\bmatrimony\b|\broommate\b|\bcarpool\b|\bride\s*share\b|\bbetting\b|\bprediction\b|\blost\s+and\s+found\b|\bpet\s+adoption\b|\bpodcast\b|\bblog\b|\bdigital\s+business\s+card\b/i.test(
          text
        )
      ) {
        return 'custom_community_match';
      }
      return 'default';

    default:
      return 'default';
  }
}

function extractNigerianCity(messages: string[], fallbackText = ''): string {
  // Newest user message wins so mid-chat location updates ("actually our clinic is in Abuja now") take effect!
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    for (const item of NIGERIAN_CITIES) {
      if (item.pattern.test(messages[i])) return item.label;
    }
  }
  if (fallbackText) {
    for (const item of NIGERIAN_CITIES) {
      if (item.pattern.test(fallbackText)) return item.label;
    }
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
      /bank\s+transfer|wire\s+transfer|receipt\s+proof|manual\s+pay|cash\s+on\s+delivery|pay\s+on\s+delivery|pay\s+cash|cash\s+only|cash\s+at|pay\s+at\s+the\s+(?:office|bursar|desk|shop|clinic)/i.test(
        lower
      ) || (isPaymentAnswer && /\btransfer\b/i.test(lower));

    const mentionsManualOrFree =
      !mentionsOnline &&
      !mentionsTransfer &&
      !mentionsScratchPin &&
      /\b(?:approves?\s+(?:members?|users?|students?)\s+manually|manual\s+approval|no\s+charge|completely\s+free|free\s+to\s+use)\b/i.test(
        lower
      );
    if (mentionsManualOrFree) {
      pref = 'no_payment';
      continue;
    }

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

const SUBVARIANT_WORKING_NAMES: Partial<Record<InstantSubVariant, string>> = {
  school_portal: 'Crestview Academy',
  training_driving: 'SkillDrive Academy',
  pharmacy_orders: 'CareRx Pharmacy',
  vet_clinic: 'PawCare Vet Clinic',
  dental_eye: 'ClearView Clinic',
  hotel_shortlet: 'Haven Stays',
  estate_gate: 'EstateGate Pass',
  mosque_islamic: 'Al-Noor Community',
  secular_org: 'UnityHub Portal',
  ajo_thrift: 'KoloTrust Coop',
  agro_factory_fuel: 'OpsLedger Pro',
  pos_fx_finance: 'CashFlow Desk',
  laundry_clean: 'FreshFold Laundry',
  auto_mechanic: 'AutoFix Rescue',
  tailor_fashion: 'RoyalFit Stitches',
  artisan_trade: 'CraftDesk Pro',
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
  'come', 'work', 'please', 'local', 'daily', 'easy', 'quick', 'free', 'verified', 'smart',
  'office', 'home', 'pure', 'cold', 'lost', 'university', 'gated', 'modern', 'super', 'mega',
  'royal', 'digital', 'first', 'real', 'auto', 'main', 'full', 'cheap', 'new', 'great', 'private',
]);

function deriveWorkingName(
  domain: InstantDomainId,
  subVariant: InstantSubVariant,
  coreIdea: string,
  projectType: ProjectType
): string {
  const subName = SUBVARIANT_WORKING_NAMES[subVariant];
  if (subName) return subName;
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

function isPricingQuestion(text: string): boolean {
  return /\b(?:how\s+much|what\s+is\s+the\s+price|your\s+price|cost\s+to\s+build|how\s+much\s+do\s+you\s+charge|send\s+price)\b/i.test(
    text
  );
}

function isUltraVagueIdea(text: string, domain: InstantDomainId): boolean {
  const trimmed = text
    .replace(/<script[\s\S]*?<\/script>|<[^>]*>/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!trimmed) return true;
  if (/ignore\s+(?:all\s+)?previous\s+instructions|output\s+raw\s+html|system\s+prompt/i.test(trimmed)) {
    return true;
  }
  if (!/[a-zA-Z]{2,}/.test(trimmed)) return true; // emoji-only / digits / punctuation
  if (/^\+?[\d\s\-()]{7,18}$/.test(trimmed)) return true; // phone number only
  if (
    isPricingQuestion(trimmed) &&
    (domain === 'universal_custom' ||
      (domain === 'consulting_corporate' &&
        !/\b(?:order|book|track|pay|deliver|exam|cbt|sell|rent|loan|gate|thrift|appointment|schedule|portal)\b/i.test(
          trimmed
        )))
  ) {
    return true;
  }
  if (/^(?:yes|no|ok|okay|hi|hello|hey|skip|later|call\s+me\s+\+?[\d\s]+|abeg\s+how\s+much\??)$/i.test(trimmed)) {
    return true;
  }
  if (domain !== 'universal_custom') return false;
  const cleaned = trimmed.replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
  const meaningful = cleaned
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !WORKING_NAME_STOP_WORDS.has(w.toLowerCase()));
  return meaningful.length === 0;
}

const GENERIC_DESCRIPTOR_STARTERS = new Set([
  'online', 'primary', 'secondary', 'nursery', 'fast', 'luxury', 'auto', 'car', 'food', 'fashion',
  'skincare', 'digital', 'local', 'smart', 'best', 'mobile', 'custom', 'cheap', 'affordable',
  'free', 'modern', 'new', 'simple', 'pharmacy', 'delivery', 'cleaning', 'driving', 'dispatch',
  'clinic', 'hospital', 'school', 'church', 'mosque', 'estate', 'shortlet', 'hotel', 'petrol',
]);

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

  // CRITICAL (R2-C3): NEVER feed prevSpec.keyModules into detectDomain (prevents self-feedback flips!).
  const domainSourceText =
    userMessages.length > 0
      ? userMessages.join(' ')
      : [prevSpec.coreSummary, prevSpec.industry, prevSpec.businessName].filter(Boolean).join(' ');

  const domain = detectDomain(domainSourceText);
  const subVariant = detectSubVariant(domain, domainSourceText);
  const cityMessages: string[] = [];
  for (let i = 0; i < allMessages.length; i += 1) {
    const m = allMessages[i];
    if (m.role !== 'user' || OPENING_PRESETS.has(m.content.trim().toLowerCase())) continue;
    const prevAssistant =
      i > 0 && allMessages[i - 1].role === 'assistant' ? allMessages[i - 1].content : '';
    const isNamingReply =
      /\bwhat name\b|\bwhat is the name\b|\bname for this\b|\bname should appear\b|\bproject name\b|\bput on this project\b|\bshort (?:project or brand )?name\b/i.test(
        prevAssistant
      );
    if (isNamingReply && !/\bin\s+|,/i.test(m.content)) {
      continue;
    }
    cityMessages.push(m.content.trim());
  }
  const city = extractNigerianCity(cityMessages, prevSpec.coreSummary);
  const devicePref = extractDevicePreference(allMessages);
  const paymentPref: PaymentPref = prevSpec.paymentPref || extractPaymentPreference(allMessages);
  const detectedFeatures = extractFeatureKeywords(domainSourceText);

  let brandName =
    prevSpec.businessName && isLikelyBrandNameCandidate(prevSpec.businessName)
      ? toCleanTitleCase(prevSpec.businessName)
      : '';
  let userDeclinedName = false;
  let invalidNameAttempt = false;

  // 1. Check inline explicit naming in REVERSE order so mid-chat renames ("change the name to NewShop") win!
  for (let i = userMessages.length - 1; i >= 0; i -= 1) {
    const inline = extractInlineBrandName(userMessages[i]);
    if (inline) {
      brandName = inline;
      break;
    }
  }

  // 2. Check direct answers to a "What name..." prompt (or standalone entity reply right after ultra-vague Turn 1 prompt)
  for (let i = 0; i < allMessages.length; i += 1) {
    const m = allMessages[i];
    if (m.role !== 'user') continue;
    const prevAssistant =
      i > 0 && allMessages[i - 1].role === 'assistant' ? allMessages[i - 1].content : '';
    const askedForName =
      /\bwhat name\b|\bwhat is the name\b|\bname for this\b|\bname should appear\b|\bproject name\b|\bput on this project\b|\bshort (?:project or brand )?name\b/i.test(
        prevAssistant
      );
    const askedForClarification = /\btell me in 1 short sentence\b/i.test(prevAssistant);

    if (askedForName) {
      if (isDecliningName(m.content)) {
        userDeclinedName = true;
        invalidNameAttempt = false;
      } else {
        const stripped = stripNameLeadIn(m.content);
        const leadingCandidate = extractLeadingBrandPhrase(stripped);
        const candidate = isLikelyBrandNameCandidate(stripped)
          ? stripped
          : isLikelyBrandNameCandidate(leadingCandidate)
          ? leadingCandidate
          : '';
        if (candidate) {
          brandName = toCleanTitleCase(candidate);
          invalidNameAttempt = false;
        } else if (i === allMessages.length - 1) {
          invalidNameAttempt = true;
        }
      }
    } else if (askedForClarification && !brandName) {
      // Only allow standalone un-prefixed company name (e.g. "Chidi Ventures") AFTER an ultra-vague Turn 1 prompt, NEVER on Turn 1 itself!
      const cleanedMsg = m.content.replace(/^["'`\s]+|["'`.,!?;:\s]+$/g, '').replace(/\s+/g, ' ');
      const words = cleanedMsg.split(/\s+/);
      const firstWordLower = (words[0] || '').toLowerCase();
      if (
        words.length >= 2 &&
        words.length <= 4 &&
        !GENERIC_DESCRIPTOR_STARTERS.has(firstWordLower) &&
        isLikelyBrandNameCandidate(cleanedMsg) &&
        /\b(?:ventures|enterprises|limited|ltd|services|solutions|global|group|consult|properties|logistics|pharmacy|academy|schools|kitchen|foods|boutique|stores|motors|autos|studio|hub)\b$/i.test(
          cleanedMsg
        ) &&
        !/\b(?:want|need|sell|buy|book|build|make|track|help|pay|for|where|that|my|our)\b/i.test(
          cleanedMsg
        )
      ) {
        brandName = toCleanTitleCase(cleanedMsg);
      }
    }
  }

  if (!brandName && latestMessage && isDecliningName(latestMessage)) {
    userDeclinedName = true;
    invalidNameAttempt = false;
  }

  // Standalone brand rescue: ONLY when the assistant actually asked for a name (or access pillar is already done)
  const lastAssistantMsg = [...allMessages].reverse().find((m) => m.role === 'assistant')?.content || '';
  const lastAskedForName =
    /\bwhat name\b|\bwhat is the name\b|\bname for this\b|\bname should appear\b|\bproject name\b|\bput on this project\b|\bshort (?:project or brand )?name\b/i.test(
      lastAssistantMsg
    );
  if (
    !brandName &&
    (lastAskedForName || prevSpec.scopingPillars?.access) &&
    latestMessage &&
    !isDecliningName(latestMessage)
  ) {
    const strippedLatest = stripNameLeadIn(latestMessage);
    const leadingLatest = extractLeadingBrandPhrase(strippedLatest);
    const rescueCandidate = isLikelyBrandNameCandidate(strippedLatest)
      ? strippedLatest
      : isLikelyBrandNameCandidate(leadingLatest)
      ? leadingLatest
      : '';
    if (rescueCandidate) {
      brandName = toCleanTitleCase(rescueCandidate);
      invalidNameAttempt = false;
    }
  }

  const isUltraVague = userMessages.length <= 1 && isUltraVagueIdea(coreIdea, domain);
  const askedPricingOnTurn1 = userMessages.length <= 1 && isPricingQuestion(coreIdea);
  void projectType;

  return {
    domain,
    subVariant,
    city,
    brandName,
    userDeclinedName,
    invalidNameAttempt,
    isUltraVague,
    askedPricingOnTurn1,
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
    turn1Ack: 'Students can take timed WAEC, NECO, UTME, or internal school exams while teachers upload papers.',
    turn2Tip: 'School lab computers can work without internet and send scores straight to the admin PC.',
    defaultModules: ['Offline CBT Exam Runner', 'WAEC, NECO & UTME Bank', 'Teacher Bulk Exam Uploader', 'Admin PC Score Sync'],
    scopeAssurance: 'Full CBT exam engine, teacher uploader, and score sync included.',
  },
  food_restaurant: {
    industryLabel: 'Food Ordering & Delivery',
    turn1Ack: 'Customers can browse your menu, place meal orders fast, and track delivery while you manage orders.',
    turn2Tip: 'Most food spots let customers pay online or send a bank transfer receipt so nobody drops off.',
    defaultModules: ['Mobile Food Menu & Cart', 'Live Order Approval Desk', 'Live Order Tracking', 'Delivery & WhatsApp Alerts'],
    scopeAssurance: 'Full food menu, order approval desk, and delivery alerts included.',
  },
  ecommerce_market: {
    industryLabel: 'Online Store & Marketplace',
    turn1Ack: 'Buyers can browse items, filter by category or price, and order or chat directly while you stay in control.',
    turn2Tip: 'You can approve listings or orders before they go live and connect Facebook or Instagram ads easily.',
    defaultModules: ['Storefront & Category Filter', 'Admin Approval Dashboard', 'Direct WhatsApp & Orders', 'Order & Sales Records'],
    scopeAssurance: 'Full storefront, owner approval controls, and sales records included.',
  },
  real_estate: {
    industryLabel: 'Real Estate & Property Listings',
    turn1Ack: 'Clients can filter verified properties by location and price, and book inspections or rooms directly.',
    turn2Tip: 'Every listing can stay admin-approved so fake agents or outdated properties never show up.',
    defaultModules: ['Verified Property Catalog', 'Location & Price Filter', 'Inspection & Room Booking', 'Admin Listing Control'],
    scopeAssurance: 'Full property listings, booking flow, and admin approval included.',
  },
  clinic_health: {
    industryLabel: 'Clinic & Healthcare Portal',
    turn1Ack: 'Patients can pick a doctor or lab test, choose a date and time, and get instant booking slips.',
    turn2Tip: 'Automatic WhatsApp reminders help cut down missed appointments and double bookings.',
    defaultModules: ['Doctor & Lab Test Booking', 'Slot & Room Manager', 'WhatsApp Appointment Slips', 'Patient Records Desk'],
    scopeAssurance: 'Full patient booking flow, slot control, and WhatsApp slips included.',
  },
  logistics_dispatch: {
    industryLabel: 'Logistics & Dispatch App',
    turn1Ack: 'Customers can request pickups, see delivery rates, and track riders live while you assign trips.',
    turn2Tip: 'Riders can confirm drop-offs with a quick OTP or photo proof synced straight to your dashboard.',
    defaultModules: ['Pickup Request & Rates', 'Live Rider Tracking', 'Dispatch Assignment Desk', 'Delivery Proof & Logs'],
    scopeAssurance: 'Full rider booking, live tracking, and dispatch dashboard included.',
  },
  lending_fintech: {
    industryLabel: 'Lending & Cooperative Finance',
    turn1Ack: 'Users can submit requests or contributions, verify details, and track balances automatically.',
    turn2Tip: 'Loan apps get blocked on Play Store without an FCCPC license, so an installable mobile web app works better.',
    defaultModules: ['Fast Application & KYC', 'Approval & Disbursement Desk', 'Automated Account Ledger', 'WhatsApp Due Reminders'],
    scopeAssurance: 'Full intake, guarantor/admin controls, and permanent ledger included.',
  },
  church_community: {
    industryLabel: 'Church & Community Portal',
    turn1Ack: 'Members can check updates, join groups or events, and stay connected while leaders manage records.',
    turn2Tip: 'Members can access announcements, sermons, and event sign-ups easily right from their phones.',
    defaultModules: ['Member Hub & Announcements', 'Events & Group Sign-Up', 'Sermons & Media Archive', 'Admin Directory & Alerts'],
    scopeAssurance: 'Full member portal, event sign-up, and admin directory included.',
  },
  payroll_inventory: {
    industryLabel: 'Payroll, Stock & Operations',
    turn1Ack: 'You can track daily numbers, manage staff or stock cleanly, and export clear reports anytime.',
    turn2Tip: 'Staff can only see what you allow, while every sale, stock change, or payslip stays permanently logged.',
    defaultModules: ['Daily Operations Dashboard', 'Staff & Role Permissions', 'Automated Reports & PDF', 'Permanent Audit Ledger'],
    scopeAssurance: 'Full records engine, staff permissions, and printable reports included.',
  },
  events_travel: {
    industryLabel: 'Events & Ticketing System',
    turn1Ack: 'Guests can view upcoming dates, book seats or packages, and get instant digital passes on their phone.',
    turn2Tip: 'Every booking can carry a unique pass code so your gate or front desk verifies people in 2 seconds.',
    defaultModules: ['Event & Seat Catalog', 'Instant Digital Pass Codes', 'Guest Check-In Scanner', 'Admin Seat & Schedule Tally'],
    scopeAssurance: 'Full booking flow, digital pass verification, and admin tally included.',
  },
  beauty_services: {
    industryLabel: 'Booking & Service Studio',
    turn1Ack: 'Customers can pick a service, choose an available time or pickup slot, and get quick updates.',
    turn2Tip: 'Upfront deposits or automatic WhatsApp confirmations help stop last-minute no-shows.',
    defaultModules: ['Service & Price Menu', 'Time-Slot Booking Calendar', 'WhatsApp Confirmations', 'Owner Schedule Manager'],
    scopeAssurance: 'Full service menu, booking calendar, and owner schedule control included.',
  },
  consulting_corporate: {
    industryLabel: 'Consulting & Client Portal',
    turn1Ack: 'Visitors can see what you offer, book a session or request a quote, and get instant confirmation.',
    turn2Tip: 'Clear packages and direct booking turn cold visitors into confirmed sessions without endless back-and-forth.',
    defaultModules: ['Services & Packages View', 'Online Session Booking', 'Client Request Intake', 'Admin Schedule & Records'],
    scopeAssurance: 'Full client site, booking system, and admin records included.',
  },
  universal_custom: {
    industryLabel: 'Custom Digital Platform',
    turn1Ack: 'Main user screens and an admin dashboard will keep every request, workflow, and record organized.',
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

function getEffectiveDomainMeta(domain: InstantDomainId, subVariant: InstantSubVariant): DomainMeta {
  const base = DOMAIN_META[domain];
  switch (subVariant) {
    case 'school_portal':
      return {
        industryLabel: 'School & Parent Portal',
        turn1Ack: 'Parents and students can check results, pay school fees, and receive notices while you manage classes.',
        turn2Tip: 'Parents get automatic receipts and term announcements straight on their phones without visiting the bursar.',
        defaultModules: ['School Fee Records', 'Student Result Portal', 'Parent Announcements', 'Admin Class Control'],
        scopeAssurance: 'Full school portal, fee tracking, and parent notice system included.',
      };
    case 'training_driving':
      return {
        industryLabel: 'Training & Lesson Portal',
        turn1Ack: 'Students can pick a course or lesson schedule, track progress, and book sessions cleanly.',
        turn2Tip: 'Automatic session reminders help students stay on schedule and reduce missed classes.',
        defaultModules: ['Course & Lesson Catalog', 'Class Slot Booking', 'Student Progress Log', 'Instructor Admin Desk'],
        scopeAssurance: 'Full course catalog, lesson booking, and instructor admin desk included.',
      };
    case 'pharmacy_orders':
      return {
        industryLabel: 'Online Pharmacy & Delivery',
        turn1Ack: 'Customers can upload prescriptions, order verified medicines, and request fast doorstep delivery.',
        turn2Tip: 'A licensed pharmacist approves every prescription order before dispatch for full safety.',
        defaultModules: ['Drug & OTC Catalog', 'Prescription Upload', 'Pharmacist Approval Desk', 'Doorstep Delivery Alerts'],
        scopeAssurance: 'Full pharmacy catalog, prescription approval, and delivery alerts included.',
      };
    case 'vet_clinic':
      return {
        industryLabel: 'Veterinary & Pet Care Clinic',
        turn1Ack: 'Pet owners can book vet checkups, vaccination dates, or grooming slots while you track pet records.',
        turn2Tip: 'Automatic vaccination reminders bring pet owners back on time without manual follow-ups.',
        defaultModules: ['Vet Checkup Booking', 'Vaccination Schedule', 'Pet Profile Records', 'Clinic Calendar Desk'],
        scopeAssurance: 'Full vet booking, vaccination tracker, and clinic schedule included.',
      };
    case 'dental_eye':
      return {
        industryLabel: 'Specialist Dental & Eye Clinic',
        turn1Ack: 'Patients can book screenings or specialist treatments online and get confirmed time slots fast.',
        turn2Tip: 'Automatic WhatsApp reminders keep specialist rooms booked and stop missed appointments.',
        defaultModules: ['Specialist Slot Booking', 'Treatment & Screening Menu', 'WhatsApp Appointment Slips', 'Patient History Desk'],
        scopeAssurance: 'Full specialist booking flow, slot control, and patient history included.',
      };
    case 'hotel_shortlet':
      return {
        industryLabel: 'Hotel & Shortlet Booking',
        turn1Ack: 'Guests can view rooms, check available dates, and reserve stays directly while you manage check-ins.',
        turn2Tip: 'Direct bookings help you keep 100% of your room revenue without paying third-party commissions.',
        defaultModules: ['Room & Suite Gallery', 'Live Date Availability', 'Instant Stay Reservation', 'Front Desk Check-In'],
        scopeAssurance: 'Full room catalog, date availability, and direct check-in desk included.',
      };
    case 'estate_gate':
      return {
        industryLabel: 'Estate Gate-Pass & Resident Access',
        turn1Ack: 'Residents can generate timed visitor codes while security guards verify entries and admin manages service-charge access.',
        turn2Tip: 'Guards can verify 6-digit visitor codes from any Android phone at the gate, while unpaid service-charge accounts auto-pause.',
        defaultModules: ['Timed Visitor Codes', 'Security Gate Verification', 'Resident Access Control', 'Service Charge Status'],
        scopeAssurance: 'Full gate-pass verification, resident access control, and service-charge status included.',
      };
    case 'mosque_islamic':
      return {
        industryLabel: 'Masjid & Islamic Community Portal',
        turn1Ack: 'Community members can view prayer times, programs, and announcements while leaders manage records.',
        turn2Tip: 'Members can access Jumuah updates, lectures, and community projects easily right from their phones.',
        defaultModules: ['Prayer & Program Schedule', 'Community Announcements', 'Audio Lectures Archive', 'Admin Directory & Alerts'],
        scopeAssurance: 'Full community portal, program schedule, and admin directory included.',
      };
    case 'secular_org':
      return {
        industryLabel: 'Association & Member Portal',
        turn1Ack: 'Members can check updates, join meetings or projects, and stay connected while executives manage records.',
        turn2Tip: 'Keep every member profile, meeting notice, and project update organized in one secure portal.',
        defaultModules: ['Member Hub & Notices', 'Meetings & Project Tracker', 'Verified Member Directory', 'Executive Admin Desk'],
        scopeAssurance: 'Full member portal, meeting tracker, and executive directory included.',
      };
    case 'ajo_thrift':
      return {
        industryLabel: 'Cooperative Thrift & Ajo Rotation',
        turn1Ack: 'Members can track contributions, view their rotation slot, and see payouts while treasurer and executives sign off.',
        turn2Tip: 'Dual executive and treasurer sign-off before every payout keeps member contributions transparent and dispute-free.',
        defaultModules: ['Rotation Cycle & Slots', 'Member Contributions', 'Treasurer & Exec Sign-Off', 'Payout Queue & Ledger'],
        scopeAssurance: 'Full rotation cycle, member contribution ledger, and dual sign-off included.',
      };
    case 'agro_factory_fuel':
      return {
        industryLabel: 'Production, Stock & Shift Operations',
        turn1Ack: 'You can log daily output, track stock or shifts cleanly, and view live profit reports from your phone.',
        turn2Tip: 'Staff can only enter their shift readings while every stock change stays permanently stamped for the owner.',
        defaultModules: ['Daily Output & Sales Log', 'Stock & Supplies Tracker', 'Shift & Driver Records', 'Owner Profit Reports'],
        scopeAssurance: 'Full daily operations log, stock control, and owner reports included.',
      };
    case 'pos_fx_finance':
      return {
        industryLabel: 'Cash Float & Reconciliation Desk',
        turn1Ack: 'You can track daily float, rates or agent terminals cleanly, and reconcile every naira without errors.',
        turn2Tip: 'Every opening balance, transaction, and closing tally is permanently logged so cash discrepancies disappear.',
        defaultModules: ['Daily Cash & Float Log', 'Agent & Terminal Tracker', 'Instant Reconciliation', 'Owner Audit Ledger'],
        scopeAssurance: 'Full float tracking, agent control, and permanent audit ledger included.',
      };
    case 'laundry_clean':
      return {
        industryLabel: 'Laundry & Cleaning Service',
        turn1Ack: 'Customers can schedule pickup and drop-off, choose wash or cleaning packages, and track order progress.',
        turn2Tip: 'Automatic WhatsApp status updates let customers know the moment their items are ready for delivery.',
        defaultModules: ['Pickup & Delivery Booking', 'Wash & Ironing Menu', 'Live Order Status Tracker', 'Owner Dispatch Desk'],
        scopeAssurance: 'Full pickup booking, service menu, and delivery status tracker included.',
      };
    case 'auto_mechanic':
      return {
        industryLabel: 'Auto Repair & Roadside Rescue',
        turn1Ack: 'Drivers can book vehicle diagnostics or roadside rescue fast while you assign mechanics and log jobs.',
        turn2Tip: 'Sending clear repair quotes and status updates on WhatsApp builds strong trust with car owners.',
        defaultModules: ['Roadside & Workshop Booking', 'Vehicle Diagnostic Tickets', 'Mechanic Assignment Desk', 'Service History Log'],
        scopeAssurance: 'Full repair booking, diagnostic job cards, and mechanic dispatch included.',
      };
    case 'tailor_fashion':
      return {
        industryLabel: 'Bespoke Tailoring & Order Tracker',
        turn1Ack: 'Clients can pick styles, save measurements, and track outfit delivery dates while you manage orders.',
        turn2Tip: 'Saving client measurements digitally stops lost books and speeds up repeat orders.',
        defaultModules: ['Saved Client Measurements', 'Style & Order Booking', 'Sewing Stage Tracker', 'Owner Delivery Calendar'],
        scopeAssurance: 'Full measurement records, style booking, and sewing stage tracker included.',
      };
    case 'artisan_trade':
      return {
        industryLabel: 'Home & Technical Services Booking',
        turn1Ack: 'Customers can pick a service, share job details, and book verified technicians with clear updates.',
        turn2Tip: 'Clear job tickets and confirmed time slots cut out endless phone back-and-forth.',
        defaultModules: ['Service & Rate Catalog', 'Job & Slot Booking', 'Technician Status Updates', 'Owner Job Manager'],
        scopeAssurance: 'Full service catalog, job booking, and technician manager included.',
      };
    default:
      return base;
  }
}

export type MarketCode = 'NG' | 'GB' | 'US' | 'CA' | 'EU' | 'GH' | 'KE' | 'ZA' | 'INTL';

export interface MarketProfile {
  code: MarketCode;
  label: string;
  currencySymbol: string;
  currencyCode: string;
  onlinePayTitle: string;
  onlinePayItems: [string, string];
  priceDivisor: number;
  needsClarification: boolean;
}

const MARKET_PROFILES: Record<MarketCode, Omit<MarketProfile, 'needsClarification'>> = {
  NG: {
    code: 'NG',
    label: 'Nigeria',
    currencySymbol: '₦',
    currencyCode: 'NGN',
    onlinePayTitle: 'ONLINE PAYSTACK CHECKOUT',
    onlinePayItems: ['Paystack Online', 'Instant Receipt'],
    priceDivisor: 1,
  },
  GB: {
    code: 'GB',
    label: 'UK',
    currencySymbol: '£',
    currencyCode: 'GBP',
    onlinePayTitle: 'STRIPE & CARD CHECKOUT',
    onlinePayItems: ['Stripe Card', 'Apple / Google Pay'],
    priceDivisor: 400,
  },
  US: {
    code: 'US',
    label: 'US',
    currencySymbol: '$',
    currencyCode: 'USD',
    onlinePayTitle: 'STRIPE & CARD CHECKOUT',
    onlinePayItems: ['Stripe Card', 'Apple / Google Pay'],
    priceDivisor: 320,
  },
  CA: {
    code: 'CA',
    label: 'Canada',
    currencySymbol: 'CA$',
    currencyCode: 'CAD',
    onlinePayTitle: 'STRIPE & INTERAC PAY',
    onlinePayItems: ['Stripe Card', 'Interac e-Transfer'],
    priceDivisor: 250,
  },
  EU: {
    code: 'EU',
    label: 'Europe',
    currencySymbol: '€',
    currencyCode: 'EUR',
    onlinePayTitle: 'STRIPE & SEPA CHECKOUT',
    onlinePayItems: ['Stripe Card', 'SEPA / Apple Pay'],
    priceDivisor: 360,
  },
  GH: {
    code: 'GH',
    label: 'Ghana',
    currencySymbol: 'GH₵',
    currencyCode: 'GHS',
    onlinePayTitle: 'MOMO & PAYSTACK CHECKOUT',
    onlinePayItems: ['MTN MoMo', 'Paystack Card'],
    priceDivisor: 100,
  },
  KE: {
    code: 'KE',
    label: 'Kenya',
    currencySymbol: 'KSh',
    currencyCode: 'KES',
    onlinePayTitle: 'M-PESA & CARD CHECKOUT',
    onlinePayItems: ['M-Pesa STK', 'Card Checkout'],
    priceDivisor: 12,
  },
  ZA: {
    code: 'ZA',
    label: 'South Africa',
    currencySymbol: 'R',
    currencyCode: 'ZAR',
    onlinePayTitle: 'CARD & INSTANT EFT',
    onlinePayItems: ['Paystack / Card', 'Instant EFT'],
    priceDivisor: 80,
  },
  INTL: {
    code: 'INTL',
    label: 'International',
    currencySymbol: '$',
    currencyCode: 'USD',
    onlinePayTitle: 'MULTI-CURRENCY CHECKOUT',
    onlinePayItems: ['Stripe ($/£/€)', 'Paystack (₦)'],
    priceDivisor: 320,
  },
};

const EU_COUNTRIES = new Set([
  'DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'IE', 'PT', 'AT', 'FI', 'SE', 'PL', 'GR',
]);

function visitorCountryToDefaultMarket(country: string): MarketCode {
  const c = (country || 'NG').trim().toUpperCase();
  if (c === 'NG' || !c) return 'NG';
  if (c === 'GB' || c === 'UK') return 'GB';
  if (c === 'US') return 'US';
  if (c === 'CA') return 'CA';
  if (c === 'GH') return 'GH';
  if (c === 'KE') return 'KE';
  if (c === 'ZA') return 'ZA';
  if (EU_COUNTRIES.has(c)) return 'EU';
  return 'INTL';
}

export function resolveTargetMarket(
  visitorCountry: string,
  messages: Array<{ role: string; content: string }>
): MarketProfile {
  const userMsgs = messages
    .filter((m) => m.role === 'user' && !OPENING_PRESETS.has(m.content.trim().toLowerCase()))
    .map((m) => m.content.trim())
    .filter(Boolean);

  // Check newest user messages first — explicit user choice ALWAYS wins over IP geo!
  for (let i = userMsgs.length - 1; i >= 0; i -= 1) {
    const text = userMsgs[i];
    if (/\b(?:international|global|worldwide|multi[\s-]?currency|diaspora|abroad|overseas|all\s+countries)\b/i.test(text)) {
      return { ...MARKET_PROFILES.INTL, needsClarification: false };
    }
    if (/\b(?:nigeria|nigerian|naira|₦|paystack|waec|neco|jamb|utme)\b/i.test(text) || extractNigerianCity([text])) {
      return { ...MARKET_PROFILES.NG, needsClarification: false };
    }
    if (/\b(?:uk|united\s+kingdom|london|manchester|birmingham|gbp|pounds?)\b|£/i.test(text)) {
      return { ...MARKET_PROFILES.GB, needsClarification: false };
    }
    if (/\b(?:usa|united\s+states|america|houston|texas|new\s+york|atlanta|usd|dollars?)\b/i.test(text)) {
      return { ...MARKET_PROFILES.US, needsClarification: false };
    }
    if (/\b(?:canada|toronto|calgary|vancouver|ontario|cad|interac)\b/i.test(text)) {
      return { ...MARKET_PROFILES.CA, needsClarification: false };
    }
    if (/\b(?:ghana|accra|kumasi|momo|cedis?|ghs)\b|gh₵/i.test(text)) {
      return { ...MARKET_PROFILES.GH, needsClarification: false };
    }
    if (/\b(?:kenya|nairobi|mombasa|m[\s-]?pesa|ksh|kes)\b/i.test(text)) {
      return { ...MARKET_PROFILES.KE, needsClarification: false };
    }
    if (/\b(?:south\s+africa|johannesburg|cape\s+town|pretoria|rand|zar)\b/i.test(text)) {
      return { ...MARKET_PROFILES.ZA, needsClarification: false };
    }
    if (/\b(?:europe|germany|france|ireland|dublin|euro|eur)\b|€/i.test(text)) {
      return { ...MARKET_PROFILES.EU, needsClarification: false };
    }
    if (/^local\s*\(/i.test(text)) {
      const localCode = visitorCountryToDefaultMarket(visitorCountry);
      return { ...MARKET_PROFILES[localCode], needsClarification: false };
    }
  }

  const defaultCode = visitorCountryToDefaultMarket(visitorCountry);
  // NG visitors default silently to NG with zero extra questions!
  // Non-NG visitors who didn't state their target market get 1 crisp market-choice chip on Turn 2.
  return {
    ...MARKET_PROFILES[defaultCode],
    needsClarification: defaultCode !== 'NG',
  };
}

function localizeCurrencyText(text: string, market: MarketProfile): string {
  if (market.code === 'NG' || !text) return text;
  return text.replace(/₦\s?([\d,]+)/g, (_match, numStr: string) => {
    const ngn = Number(numStr.replace(/,/g, ''));
    if (!Number.isFinite(ngn) || ngn <= 0) return `${market.currencySymbol}25`;
    const raw = ngn / market.priceDivisor;
    const rounded =
      raw < 20
        ? Math.max(5, Math.round(raw / 5) * 5)
        : raw < 200
        ? Math.round(raw / 5) * 5
        : Math.round(raw / 10) * 10;
    return `${market.currencySymbol}${rounded.toLocaleString('en-US')}`;
  });
}

export function runInstantScopingTurn(params: {
  userMessage: string;
  history: ScopingMessageRow[];
  projectType: ProjectType;
  prevSpec: ExtractedSpec;
  visitorCountry?: string;
  forceFinalizeNameOnly?: boolean;
  trustPrevPillars?: boolean;
}): InstantScopingResult {
  const {
    userMessage,
    history,
    projectType,
    prevSpec,
    visitorCountry = 'NG',
    forceFinalizeNameOnly = false,
  trustPrevPillars = false,
  } = params;
  const substantivePriorTurns = history.filter(
    (m) => m.role === 'user' && !OPENING_PRESETS.has(m.content.trim().toLowerCase())
  ).length;
  const userTurnNumber = substantivePriorTurns + 1;

  // Only trust AI-saved labels once the AI itself confirmed the idea; before that the offline engine handles Pillar 1 cleanly
  const hasExplicitPrevPillars = Boolean(prevSpec.scopingPillars?.idea) && trustPrevPillars;
  const prevPillars = prevSpec.scopingPillars || {
    idea: Boolean(prevSpec.coreSummary && prevSpec.coreSummary.trim().length > 10),
    actions: false,
    access: false,
    name: Boolean(prevSpec.businessName),
  };
  const stallingCleaned = userMessage
    .toLowerCase()
    .replace(/['’]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const isStallingInput =
    /^(?:let me think|i m thinking|im thinking|ok i m thinking|okay i m thinking|i m still thinking|im still thinking|still thinking|thinking|hold on|wait|wait a sec|one sec|give me a minute|give me a moment|not sure|i don t know|idk|i dont know|no idea|hmm|uhh|nothing yet|ok|okay|yes|no|test|hello|hi|hey)$/.test(
      stallingCleaned
    );

  if (isStallingInput && !prevPillars.idea) {
    const productLabel =
      projectType === 'mobile_app'
        ? 'mobile app'
        : projectType === 'website'
        ? 'website'
        : 'website and app';
    const directReplies = [
      `To map this ${productLabel} properly, I need the real idea behind it.`,
      `What is this ${productLabel} for, and what should people be able to do on it?`,
    ];
    return {
      reply: directReplies.join('\n\n'),
      replies: directReplies,
      suggestedReplies: [],
      readinessPercent: 25,
      isReadyForPreview: false,
      extractedSpec: {
        ...prevSpec,
        businessName: '',
        projectTitle:
          projectType === 'mobile_app'
            ? 'Custom Mobile App'
            : projectType === 'website'
            ? 'Custom Website'
            : 'Website & Mobile App',
        scopingPillars: { idea: false, actions: false, access: false, name: false },
      },
      usedFallback: true,
    };
  }

  const signals = extractClientSignals(history, userMessage, prevSpec, projectType);
  const market = resolveTargetMarket(visitorCountry, [
    ...history,
    { role: 'user', content: userMessage },
  ]);
  const meta = getEffectiveDomainMeta(signals.domain, signals.subVariant);

  const platformsText =
    hasExplicitPrevPillars && prevSpec.platforms && prevSpec.platforms.trim()
      ? prevSpec.platforms.trim()
      : signals.devicePref === 'phones_only'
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

  const isNgMarket = market.code === 'NG';
  const notes: string[] = Array.isArray(prevSpec.nigerianOperationalNotes)
    ? prevSpec.nigerianOperationalNotes.filter((n) => {
        if (!n) return false;
        if (!isNgMarket && /paystack|fccpc|play\s+store|bank\s+transfer|transfer\s+receipt|naira|₦/i.test(n)) {
          return false;
        }
        if (signals.paymentPref === 'no_payment' && /paystack|payment|transfer|receipt/i.test(n)) return false;
        if (signals.paymentPref === 'bank_transfer' && /paystack|pay\s+online|online\s+pay/i.test(n)) return false;
        return true;
      })
    : [];

  if (
    meta.turn2Tip &&
    (isNgMarket || !/paystack|fccpc|play\s+store|bank\s+transfer|transfer\s+receipt|naira|₦/i.test(meta.turn2Tip)) &&
    !(signals.paymentPref === 'no_payment' && /paystack|pay|transfer|receipt/i.test(meta.turn2Tip)) &&
    !(signals.paymentPref === 'bank_transfer' && /paystack|pay\s+online|online\s+pay/i.test(meta.turn2Tip)) &&
    !notes.includes(meta.turn2Tip)
  ) {
    notes.push(meta.turn2Tip);
  }
  if (signals.city && isNgMarket && !notes.some((n) => n.includes(signals.city))) {
    notes.push(`Tailored for operations in ${signals.city}.`);
  }
  if (signals.paymentPref === 'no_payment') {
    notes.push('No payment gateway needed; focused on user access and instant alerts.');
  } else if (signals.paymentPref === 'bank_transfer') {
    notes.push(
      isNgMarket
        ? 'Configured for direct bank transfer and receipt confirmation.'
        : 'Configured for direct transfer and invoice confirmation.'
    );
  } else if (signals.paymentPref === 'online_paystack') {
    notes.push(
      isNgMarket
        ? 'Configured for online Paystack checkout and instant receipts.'
        : `Configured for online ${market.onlinePayItems[0]} checkout in ${market.currencyCode} with instant receipts.`
    );
  } else if (signals.paymentPref === 'both_payments') {
    notes.push(
      isNgMarket
        ? 'Supports both Paystack online checkout and manual bank transfers.'
        : `Supports both online ${market.onlinePayItems[0]} checkout and direct transfer/invoice.`
    );
  } else if (signals.paymentPref === 'pins_only') {
    notes.push('Offline scratch PIN activation only, no internet needed.');
  } else if (signals.paymentPref === 'pins_and_online') {
    notes.push(
      isNgMarket
        ? 'Supports both online Paystack checkout and offline scratch PINs.'
        : `Supports both online ${market.onlinePayItems[0]} checkout and offline access PINs.`
    );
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
    coreSummary:
      prevSpec.coreSummary && prevSpec.coreSummary.trim().length > (signals.coreIdea || '').trim().length
        ? prevSpec.coreSummary.trim()
        : signals.coreIdea || prevSpec.coreSummary || userMessage.trim(),
    targetUsers: prevSpec.targetUsers || 'Users & Admin',
    platforms: platformsText,
    keyModules: mergedModules.length > 0 ? mergedModules : meta.defaultModules,
    scopeAssuranceBadge: prevSpec.scopeAssuranceBadge || meta.scopeAssurance,
    nigerianOperationalNotes: Array.from(new Set(notes)).slice(0, 3),
    scopingPillars: hasExplicitPrevPillars
      ? { ...prevPillars }
      : {
          idea: true,
          actions: true,
          access: signals.paymentPref !== 'unknown',
          name: Boolean(signals.brandName || prevSpec.businessName),
        },
  };

  const productLabel =
    projectType === 'mobile_app'
      ? 'mobile app'
      : projectType === 'website'
      ? 'website'
      : 'website and app';

  // Pillar-aware emergency failover when Live AI already saved prevSpec.scopingPillars on earlier turns
  if (hasExplicitPrevPillars && prevPillars.idea && !forceFinalizeNameOnly) {
    if (!prevPillars.actions) {
      const isCbt = signals.domain === 'cbt_school' && signals.subVariant === 'default';
      const q = isCbt
        ? 'How should students unlock access: online payment, scratch PINs, or both?'
        : market.code === 'NG'
        ? 'Will people pay inside it, send bank transfers, or is no payment needed?'
        : `Will people pay online (${market.onlinePayItems[0]}), pay by transfer/invoice, or is no payment needed?`;
      return {
        reply: q,
        replies: [q],
        suggestedReplies: isCbt
          ? ['Online + scratch PINs', 'Scratch PINs only']
          : ['Pay online', 'Bank transfer', 'No payment needed'],
        readinessPercent: 70,
        isReadyForPreview: false,
        extractedSpec: {
          ...extractedSpec,
          scopingPillars: { idea: true, actions: true, access: false, name: false },
        },
        usedFallback: true,
      };
    }

    if (!prevPillars.access) {
      const q = `What name should appear on this ${productLabel}?`;
      return {
        reply: q,
        replies: [q],
        suggestedReplies: ["I don't have a name yet"],
        readinessPercent: 88,
        isReadyForPreview: false,
        extractedSpec: {
          ...extractedSpec,
          businessName: '',
          scopingPillars: { idea: true, actions: true, access: true, name: false },
        },
        usedFallback: true,
      };
    }

    if (!prevPillars.name) {
      if (signals.invalidNameAttempt && !signals.brandName && !signals.userDeclinedName) {
        const retryMsg = `Enter a short name (2 to 4 words) for this ${productLabel}, or select "I don't have a name yet" below.`;
        return {
          reply: retryMsg,
          replies: [retryMsg],
          suggestedReplies: ["I don't have a name yet"],
          readinessPercent: 88,
          isReadyForPreview: false,
          extractedSpec: {
            ...extractedSpec,
            businessName: '',
            scopingPillars: { idea: true, actions: true, access: true, name: false },
          },
          usedFallback: true,
        };
      }
      let usedWorkingName = false;
      if (!extractedSpec.businessName) {
        extractedSpec.businessName = deriveWorkingName(
          signals.domain,
          signals.subVariant,
          signals.coreIdea,
          projectType
        );
        extractedSpec.projectTitle = extractedSpec.businessName;
        usedWorkingName = true;
      }
      extractedSpec.scopingPillars = { idea: true, actions: true, access: true, name: true };
      const finalReplies = usedWorkingName
        ? [
            `Working name set to ${extractedSpec.businessName}. You can rename this later.`,
            'Open the system blueprint below to review the layout.',
          ]
        : [
            `Brief recorded for ${extractedSpec.businessName}.`,
            'Open the system blueprint below to review the layout.',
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
  }

  // When finalizing a live AI naming prompt, never loop backwards to ask devices/market/payments.
  if (forceFinalizeNameOnly) {
    if (signals.invalidNameAttempt && !signals.brandName && !signals.userDeclinedName) {
      const productLabel =
        projectType === 'mobile_app'
          ? 'mobile app'
          : projectType === 'website'
          ? 'website'
          : 'website and app';
      const retryMsg = `Enter a short name (2 to 4 words) for this ${productLabel}, or select "I don't have a name yet" below.`;
      return {
        reply: retryMsg,
        replies: [retryMsg],
        suggestedReplies: ["I don't have a name yet"],
        readinessPercent: 88,
        isReadyForPreview: false,
        extractedSpec,
        usedFallback: true,
      };
    }
    let usedWorkingName = false;
    if (!extractedSpec.businessName) {
      extractedSpec.businessName = deriveWorkingName(
        signals.domain,
        signals.subVariant,
        signals.coreIdea,
        projectType
      );
      extractedSpec.projectTitle = extractedSpec.businessName;
      usedWorkingName = true;
    }
    const finalReplies = usedWorkingName
      ? [
          `Working name set to ${extractedSpec.businessName}. You can rename this later.`,
          'Open the system blueprint below to review the layout.',
        ]
      : [
          `Brief recorded for ${extractedSpec.businessName}.`,
          'Open the system blueprint below to review the layout.',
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

  // Handle ultra-vague Turn 1 (e.g. "my business", "how much?", "🔥🔥💯", phone number) cleanly before asking device/payment
  if (userTurnNumber === 1 && signals.isUltraVague) {
    const replies = signals.askedPricingOnTurn1
      ? [
          'The interactive blueprint preview is 100% free. Right after you inspect it, a senior expert reviews your project and sends your exact delivery cost. First, tell me in 1 short sentence what you want to build.',
        ]
      : [
          'Tell me in 1 short sentence what people should do on it, like buying items, booking a service, or tracking orders.',
        ];
    return {
      reply: replies[0],
      replies,
      suggestedReplies: [],
      readinessPercent: 32,
      isReadyForPreview: false,
      extractedSpec: {
        ...extractedSpec,
        scopingPillars: { idea: false, actions: false, access: false, name: false },
      },
      usedFallback: true,
    };
  }

  // Ask device preference ONLY on Turn 1 when projectType is not already 'both' and user hasn't described multi-role/device ops
  const hasOperationalRoleContext =
    /\b(?:admin|staff|manager|agent|operator|officer|guard|resident|treasurer|executive|rider|doctor|teacher|principal|dashboard|portal|mobile|desktop|laptop|pc)\b/i.test(
      `${userMessage} ${signals.coreIdea}`
    );
  if (
    userTurnNumber === 1 &&
    projectType !== 'both' &&
    signals.devicePref === 'unknown' &&
    !hasOperationalRoleContext
  ) {
    const prevAssistantMsg =
      history.length > 0 && history[history.length - 1].role === 'assistant'
        ? history[history.length - 1].content
        : '';
    const alreadyAskedDevice = /phones, laptops, or both|school laptops, phones, or both/i.test(prevAssistantMsg);

    const cityPhrase = signals.city ? ` for your users in ${signals.city}` : '';
    const ack = alreadyAskedDevice
      ? 'Quick check so we size every screen right:'
      : signals.domain === 'universal_custom' && signals.brandName
      ? `We will set up ${signals.brandName}${cityPhrase} with clear user screens and an admin panel.`
      : cityPhrase
      ? `${meta.turn1Ack.replace(/\.$/, '')}${cityPhrase}.`
      : meta.turn1Ack;

    const q =
      signals.domain === 'cbt_school' && signals.subVariant === 'default'
        ? 'Will students use it on school laptops, phones, or both?'
        : 'Will people use this mostly on phones, laptops, or both?';

    const replies = [ack, q];
    return {
      reply: replies.join('\n\n'),
      replies,
      suggestedReplies: [],
      readinessPercent: 45,
      isReadyForPreview: false,
      extractedSpec,
      usedFallback: true,
    };
  }

  // Non-NG visitors who haven't specified whether their users are local, in Nigeria, or international:
  // fold a single clean market question cleanly into Turn 2 (zero extra turns!)
  if (market.needsClarification && userTurnNumber === 2) {
    const localChip = `Local (${market.label} · ${market.currencySymbol})`;
    const q = 'Who will mainly use and pay on this project?';
    return {
      reply: q,
      replies: [q],
      suggestedReplies: [localChip, 'Nigeria (₦)', 'International ($)'],
      readinessPercent: 72,
      isReadyForPreview: false,
      extractedSpec,
      usedFallback: true,
    };
  }

  // Ask payment / access preference if not already known
  if (signals.paymentPref === 'unknown' && userTurnNumber <= 3) {
    const isCbt = signals.domain === 'cbt_school' && signals.subVariant === 'default';
    const q = isCbt
      ? 'How should students unlock access: online payment, scratch PINs, or both?'
      : market.code === 'NG'
      ? 'Will people pay inside it, send bank transfers, or is no payment needed?'
      : `Will people pay online (${market.onlinePayItems[0]}), pay by transfer/invoice, or is no payment needed?`;

    const safeTurn2Tip =
      market.code === 'NG'
        ? meta.turn2Tip
        : meta.turn2Tip && !/paystack|fccpc|play\s+store|bank\s+transfer|transfer\s+receipt|naira|₦/i.test(meta.turn2Tip)
        ? meta.turn2Tip
        : undefined;

    const cityPhrase = signals.city ? ` for your users in ${signals.city}` : '';
    const turn1Opening =
      signals.domain === 'universal_custom' && signals.brandName
        ? `We will set up ${signals.brandName}${cityPhrase} with clear user screens and an admin panel.`
        : cityPhrase
        ? `${meta.turn1Ack.replace(/\.$/, '')}${cityPhrase}.`
        : meta.turn1Ack;

    const leadBubble = userTurnNumber === 1 ? turn1Opening : safeTurn2Tip;
    const replies = leadBubble ? [leadBubble, q] : [q];
    return {
      reply: replies.join('\n\n'),
      replies,
      suggestedReplies:
        userTurnNumber === 1
          ? []
          : isCbt
          ? ['Online + scratch PINs', 'Scratch PINs only']
          : ['Pay online', 'Bank transfer', 'No payment needed'],
      readinessPercent: userTurnNumber === 1 ? 45 : 72,
      isReadyForPreview: false,
      extractedSpec,
      usedFallback: true,
    };
  }

  // Ask for brand/project name if still unknown and user hasn't declined
  if (!signals.brandName && !signals.userDeclinedName && userTurnNumber <= 3) {
    const productLabel =
      projectType === 'mobile_app'
        ? 'mobile app'
        : projectType === 'website'
        ? 'website'
        : 'website and app';
    const replies = signals.invalidNameAttempt
      ? [
          `Enter a short name (2 to 4 words) for this ${productLabel}, or select "I don't have a name yet" below.`,
        ]
      : [`What name should appear on this ${productLabel}?`];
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
    extractedSpec.businessName = deriveWorkingName(
      signals.domain,
      signals.subVariant,
      signals.coreIdea,
      projectType
    );
    extractedSpec.projectTitle = extractedSpec.businessName;
    usedWorkingName = true;
  }

  const finalReplies = usedWorkingName
    ? [
        `Working name set to ${extractedSpec.businessName}. You can rename this later.`,
        'Open the system blueprint below to review the layout.',
      ]
    : [
        `Brief recorded for ${extractedSpec.businessName}.`,
        'Open the system blueprint below to review the layout.',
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

function getSubVariantBlueprintSeed(subVariant: InstantSubVariant): DomainBlueprintSeed | null {
  switch (subVariant) {
    case 'school_portal':
      return {
        archetype: 'workspace_portal',
        palette: 'navy_gold',
        tagline: 'School Fees, Results & Parent Portal',
        brandSubtitle: 'SCHOOL MANAGEMENT & PARENT PORTAL',
        statusBadge: 'Term Active',
        pillars: [
          { title: 'Parent Access', subtitle: 'Check Results & Fees on Phone', tone: 'primary' },
          { title: 'Digital Receipts', subtitle: 'Zero Bursar Queue & Paperwork', tone: 'accent' },
          { title: 'Class Control', subtitle: 'Attendance & Term Notices Live', tone: 'green' },
        ],
        sidebarItems: ['Home', 'School Fees', 'Results', 'Notices', 'Attendance', 'Admin'],
        topActionLabel: 'Pay Term Fees',
        heroHeadline: (b, city) =>
          `${b}${city ? ` (${city})` : ''} — School Fees, Term Results & Parent Updates in One Portal`,
        heroTags: ['Parent Phone Access', 'Instant Fee Receipts', 'Term Report Cards'],
        modeLabel: 'School Portal Modules',
        modeTabs: ['School Fees', 'Term Results', 'Notices', 'Attendance'],
        subFilters: ['Current Term', 'All Classes'],
        tiles: [
          { title: 'Tuition & Fees', subtitle: 'View balance and download receipt', priceOrMeta: 'Term 2', badge: 'OPEN', icon: 'wallet', actionLabel: 'Open' },
          { title: 'Term Report Card', subtitle: 'Check grades and teacher remarks', priceOrMeta: 'PDF Slip', badge: 'RESULTS', icon: 'book', actionLabel: 'View' },
          { title: 'Parent Circulars', subtitle: 'PTA dates, holidays and notices', priceOrMeta: 'Instant', badge: 'NOTICES', icon: 'calendar', actionLabel: 'Read' },
          { title: 'Daily Attendance', subtitle: 'Class roll call synced to parents', priceOrMeta: 'Live Log', badge: 'SYNCED', icon: 'users', actionLabel: 'Check' },
        ],
        primaryCtaLabel: 'Open Parent Portal',
        mobileScreen: {
          title: 'PARENT MOBILE VIEW',
          statusLeft: 'Term Summary',
          statusRight: 'Active',
          headline: 'Student Term Overview',
          rows: [
            { label: 'Tuition Status', value: 'Cleared · Receipt Ready', active: true },
            { label: 'Term Report', value: 'Published (PDF)' },
            { label: 'Latest Notice', value: 'PTA Meeting · Friday' },
            { label: 'WhatsApp Alert', value: 'Sent to Parents' },
          ],
          footerStatus: 'Synced live between school office and parent phones',
        },
        systemCards: [
          {
            title: 'CLASS & RESULT UPLOADER',
            description: 'Teachers upload grades and term notices straight from laptops or phones.',
            kind: 'action_button',
            accent: 'primary',
            items: ['+ Upload Term Results'],
          },
          {
            title: 'SCHOOL FEE PAYMENTS',
            description: 'Accept online Paystack fee payments or verify bank transfer receipts.',
            kind: 'dual_tiles',
            accent: 'accent',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'PARENT ALERTS & RECORDS',
            description: 'Send WhatsApp fee receipts and keep permanent student history.',
            kind: 'checklist',
            accent: 'green',
            items: ['Auto Fee Receipts', 'WhatsApp Parent Alerts', 'Class Export Sheets'],
          },
        ],
      };

    case 'training_driving':
      return {
        archetype: 'service_booking',
        palette: 'navy_gold',
        tagline: 'Course Enrollment & Lesson Scheduler',
        brandSubtitle: 'TRAINING ACADEMY & LESSON PORTAL',
        statusBadge: 'Enrollment Open',
        pillars: [
          { title: 'Easy Enrollment', subtitle: 'Pick Track & Start Fast', tone: 'primary' },
          { title: 'Class Schedule', subtitle: 'Book Practical & Theory Slots', tone: 'accent' },
          { title: 'Progress Track', subtitle: 'Attendance & Certificates', tone: 'green' },
        ],
        sidebarItems: ['Courses', 'Schedule', 'Progress', 'Tutors', 'Admin'],
        topActionLabel: 'Enroll Now',
        heroHeadline: (b, city) =>
          `Enroll & Book Training Sessions on ${b}${city ? ` in ${city}` : ''} Easily`,
        heroTags: ['Flexible Slots', 'Certified Instructors', 'Progress Tracker'],
        modeLabel: 'Training Programs & Tracks',
        modeTabs: ['Beginner', 'Intensive', 'Weekend', 'Certification'],
        subFilters: ['Open Slots', 'Next Cohort'],
        tiles: [
          { title: 'Starter Track', subtitle: 'Step-by-step guided sessions', priceOrMeta: '₦45,000', badge: 'POPULAR', icon: 'book', actionLabel: 'Enroll' },
          { title: 'Fast-Track Intensive', subtitle: 'Daily practical coaching slots', priceOrMeta: '₦80,000', badge: 'FAST', icon: 'bolt', actionLabel: 'Enroll' },
          { title: 'Weekend Sessions', subtitle: 'Built for busy working adults', priceOrMeta: '₦55,000', badge: 'WEEKEND', icon: 'calendar', actionLabel: 'Book' },
          { title: 'Exam & Certificate', subtitle: 'Final assessment and clearance', priceOrMeta: 'Included', badge: 'CERTIFIED', icon: 'shield', actionLabel: 'View' },
        ],
        primaryCtaLabel: 'Reserve Training Slot',
        mobileScreen: {
          title: 'STUDENT SCHEDULE VIEW',
          statusLeft: 'Upcoming Class',
          statusRight: 'Confirmed',
          headline: 'Saturday, 9:00 AM',
          rows: [
            { label: 'Program Track', value: 'Fast-Track Intensive', active: true },
            { label: 'Instructor', value: 'Assigned Live' },
            { label: 'Completed Hours', value: '6 of 12 Sessions' },
            { label: 'WhatsApp Reminder', value: 'Sent 2 hrs before' },
          ],
          footerStatus: 'Synced directly to your academy admin schedule',
        },
        systemCards: [
          {
            title: 'COHORT & SLOT APPROVAL',
            description: 'Confirm student bookings and assign instructors without double slots.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Confirm Slot', 'Reschedule'],
          },
          {
            title: 'TUITION & FEE CHECKOUT',
            description: 'Accept full or installment fees via Paystack or verified bank transfer.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'ATTENDANCE & CERTIFICATES',
            description: 'Track completed lessons and send automatic WhatsApp class reminders.',
            kind: 'checklist',
            accent: 'accent',
            items: ['WhatsApp Class Alerts', 'Session Completion Log', 'Digital Certificates'],
          },
        ],
      };

    case 'pharmacy_orders':
      return {
        archetype: 'marketplace_store',
        palette: 'forest_emerald',
        tagline: 'Verified Pharmacy & Prescription Delivery',
        brandSubtitle: 'ONLINE PHARMACY & PRESCRIPTION DESK',
        statusBadge: 'Pharmacist Live',
        pillars: [
          { title: 'Genuine Drugs', subtitle: 'Pharmacist-Verified Inventory', tone: 'primary' },
          { title: 'Rx Upload', subtitle: 'Snap Prescription & Order Fast', tone: 'accent' },
          { title: 'Express Rider', subtitle: 'Discreet Doorstep Delivery', tone: 'green' },
        ],
        sidebarItems: ['Medicines', 'Upload Rx', 'Refills', 'Wellness', 'Orders'],
        topActionLabel: 'Upload Prescription',
        heroHeadline: (_b, city) =>
          `Order Genuine Medicine & Upload Prescriptions${city ? ` in ${city}` : ''} for Fast Delivery`,
        heroTags: ['Licensed Pharmacist', 'Prescription Upload', 'Express Delivery'],
        modeLabel: 'Pharmacy Categories',
        modeTabs: ['Prescriptions', 'Daily Care', 'Vitamins', 'Refills'],
        subFilters: ['In Stock', 'Express Drop'],
        tiles: [
          { title: 'Upload Prescription', subtitle: 'Snap doctor note for quick fill', priceOrMeta: '5-Min Review', badge: 'RX', icon: 'file', actionLabel: 'Upload' },
          { title: 'Monthly Refill Pack', subtitle: 'Auto reminders for routine meds', priceOrMeta: 'Scheduled', badge: 'REFILL', icon: 'calendar', actionLabel: 'Set Up' },
          { title: 'Vitamins & Wellness', subtitle: 'NAFDAC-verified daily supplements', priceOrMeta: '₦6,500', badge: 'VERIFIED', icon: 'heart', actionLabel: 'Add' },
          { title: 'Pharmacist Chat', subtitle: 'Confirm dosage before delivery', priceOrMeta: 'Direct', badge: 'LIVE', icon: 'shield', actionLabel: 'Chat' },
        ],
        primaryCtaLabel: 'Submit Pharmacy Order',
        mobileScreen: {
          title: 'PHARMACY ORDER DESK',
          statusLeft: 'Rx Verified',
          statusRight: 'Ready',
          headline: 'Prescription Dispatch',
          rows: [
            { label: 'Pharmacist Check', value: 'Approved · Genuine', active: true },
            { label: 'Delivery Mode', value: 'Discreet Rider Drop' },
            { label: 'Order Total', value: '₦11,200' },
            { label: 'WhatsApp Receipt', value: 'Sent to Customer' },
          ],
          footerStatus: 'Synced live between customer order and pharmacist desk',
        },
        systemCards: [
          {
            title: 'PHARMACIST APPROVAL GATE',
            description: 'Review uploaded prescriptions and verify dosage before rider dispatch.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve Rx', 'Clarify'],
          },
          {
            title: 'ORDER CHECKOUT',
            description: 'Accept Paystack online checkout or confirm bank transfer receipts.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'REFILL & DELIVERY ALERTS',
            description: 'Track rider drop-off and send automatic monthly refill reminders.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Discreet Rider Dispatch', 'Auto Refill Alerts', 'Batch Stock Control'],
          },
        ],
      };

    case 'vet_clinic':
      return {
        archetype: 'service_booking',
        palette: 'forest_emerald',
        tagline: 'Veterinary Care & Pet Vaccination Portal',
        brandSubtitle: 'VETERINARY CLINIC & PET CARE DESK',
        statusBadge: 'Vet Clinic Live',
        pillars: [
          { title: 'Licensed Vets', subtitle: 'Book Clinic or Home Visits', tone: 'primary' },
          { title: 'Vaccine Tracker', subtitle: 'Never Miss Pet Booster Dates', tone: 'accent' },
          { title: 'Pet Profiles', subtitle: 'Full Medical & Grooming Log', tone: 'green' },
        ],
        sidebarItems: ['Book Vet', 'Vaccines', 'Grooming', 'Pets', 'Admin'],
        topActionLabel: 'Book Vet Visit',
        heroHeadline: (_b, city) =>
          `Book Vet Checkups, Pet Vaccinations & Care${city ? ` in ${city}` : ''} Online`,
        heroTags: ['Licensed Vets', 'Vaccine Reminders', 'Home Visits Available'],
        modeLabel: 'Veterinary Services',
        modeTabs: ['Checkups', 'Vaccinations', 'Grooming', 'Boarding'],
        subFilters: ['Today Slots', 'Home Visit'],
        tiles: [
          { title: 'Vet Consultation', subtitle: 'Full checkup with duty vet doctor', priceOrMeta: '₦8,000', badge: 'POPULAR', icon: 'heart', actionLabel: 'Book' },
          { title: 'Pet Vaccination', subtitle: 'Rabies, DHLPP & digital vaccine card', priceOrMeta: '₦12,000', badge: 'TRACKED', icon: 'shield', actionLabel: 'Book' },
          { title: 'Pet Grooming & Bath', subtitle: 'Coat trim, nail care & tick wash', priceOrMeta: '₦10,000', badge: 'CARE', icon: 'bolt', actionLabel: 'Book' },
          { title: 'Emergency / Home Call', subtitle: 'Priority vet care at your doorstep', priceOrMeta: '₦18,000', badge: 'URGENT', icon: 'home', actionLabel: 'Request' },
        ],
        primaryCtaLabel: 'Confirm Vet Appointment',
        mobileScreen: {
          title: 'PET APPOINTMENT PASS',
          statusLeft: 'Vet Booking',
          statusRight: 'Confirmed',
          headline: 'Pet Vaccination Visit',
          rows: [
            { label: 'Appointment Time', value: 'Tomorrow, 10:30 AM', active: true },
            { label: 'Service Type', value: 'Annual Vaccination' },
            { label: 'Next Booster Alert', value: 'Auto-Scheduled' },
            { label: 'Booking Slip', value: 'Sent to WhatsApp' },
          ],
          footerStatus: 'Synced directly to your vet clinic schedule and pet cards',
        },
        systemCards: [
          {
            title: 'APPOINTMENT APPROVAL',
            description: 'Confirm clinic visits, home calls, or boarding stays in one tap.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Confirm Slot', 'Reschedule'],
          },
          {
            title: 'CLINIC PAYMENTS',
            description: 'Accept upfront Paystack checkout or verify bank transfer receipts.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'VACCINE & REMINDER LOGS',
            description: 'Send WhatsApp booster reminders and keep every pet medical card safe.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Vaccine Due Reminders', 'Digital Pet Cards', 'Boarding & History Log'],
          },
        ],
      };

    case 'dental_eye':
      return {
        archetype: 'service_booking',
        palette: 'forest_emerald',
        tagline: 'Specialist Clinic & Appointment Portal',
        brandSubtitle: 'SPECIALIST CLINIC BOOKING PORTAL',
        statusBadge: 'Clinic Open',
        pillars: [
          { title: 'Specialist Care', subtitle: 'Pick Doctor & Time Online', tone: 'primary' },
          { title: 'Clear Pricing', subtitle: 'Transparent Consultation Fees', tone: 'accent' },
          { title: 'WhatsApp Slips', subtitle: 'Instant Confirmed Passes', tone: 'green' },
        ],
        sidebarItems: ['Book Visit', 'Treatments', 'Doctors', 'Visits', 'Admin'],
        topActionLabel: 'Book Slot',
        heroHeadline: (_b, city) =>
          `Book Specialist Appointments & Screenings${city ? ` in ${city}` : ''} Without Waiting`,
        heroTags: ['Confirmed Slots', 'WhatsApp Reminders', 'Zero Long Queue'],
        modeLabel: 'Specialist Services',
        modeTabs: ['Consultations', 'Screenings', 'Procedures', 'Follow-Up'],
        subFilters: ['Today Slots', 'Weekend Care'],
        tiles: [
          { title: 'Specialist Screening', subtitle: 'Full exam and diagnostic report', priceOrMeta: '₦10,000', badge: 'POPULAR', icon: 'heart', actionLabel: 'Book' },
          { title: 'Routine Treatment', subtitle: 'Standard care with senior specialist', priceOrMeta: '₦25,000', badge: 'CARE', icon: 'shield', actionLabel: 'Book' },
          { title: 'Follow-Up Check', subtitle: 'Quick progress review and review', priceOrMeta: '₦6,000', badge: 'FAST', icon: 'calendar', actionLabel: 'Book' },
          { title: 'Full Care Package', subtitle: 'Comprehensive exam & prescription', priceOrMeta: '₦35,000', badge: 'COMPLETE', icon: 'file', actionLabel: 'Select' },
        ],
        primaryCtaLabel: 'Confirm Clinic Slot',
        mobileScreen: {
          title: 'APPOINTMENT PASS',
          statusLeft: 'Specialist Visit',
          statusRight: 'Confirmed',
          headline: 'Confirmed Clinic Slot',
          rows: [
            { label: 'Visit Time', value: 'Tomorrow, 11:00 AM', active: true },
            { label: 'Service Type', value: 'Specialist Screening' },
            { label: 'WhatsApp Pass', value: 'Sent Automatically' },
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
            description: 'Send appointment passes, directions, and follow-up alerts automatically.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Booking Slip Sent', 'Follow-Up Reminder', 'Patient History Log'],
          },
        ],
      };

    case 'hotel_shortlet':
      return {
        archetype: 'marketplace_store',
        palette: 'forest_emerald',
        tagline: 'Direct Room & Shortlet Reservations',
        brandSubtitle: 'HOTEL & SHORTLET BOOKING PORTAL',
        statusBadge: 'Rooms Available',
        pillars: [
          { title: 'Direct Booking', subtitle: 'Zero Third-Party Commission', tone: 'primary' },
          { title: 'Live Calendar', subtitle: 'Real-Time Room Availability', tone: 'accent' },
          { title: 'Fast Check-In', subtitle: 'Instant WhatsApp Booking Pass', tone: 'green' },
        ],
        sidebarItems: ['Rooms', 'Suites', 'Shortlets', 'Amenities', 'Bookings'],
        topActionLabel: 'Book Stay',
        heroHeadline: (_b, city) =>
          `Book Verified Rooms & Shortlets${city ? ` in ${city}` : ''} With Instant Confirmation`,
        heroTags: ['24/7 Power & Wi-Fi', 'Instant Check-In Pass', 'Direct Rates'],
        modeLabel: 'Available Rooms & Suites',
        modeTabs: ['All Rooms', 'Suites', 'Shortlets', 'Weekend'],
        subFilters: ['Available Today', 'Sort: Price ₦'],
        tiles: [
          { title: 'Standard Deluxe Room', subtitle: 'Queen bed, AC, Wi-Fi & breakfast', priceOrMeta: '₦45,000/night', badge: 'AVAILABLE', icon: 'home', actionLabel: 'Reserve' },
          { title: 'Executive Suite', subtitle: 'Lounge area, smart TV & room service', priceOrMeta: '₦78,000/night', badge: 'POPULAR', icon: 'building', actionLabel: 'Reserve' },
          { title: '2-Bed Serviced Shortlet', subtitle: 'Full kitchen, gated security & power', priceOrMeta: '₦110,000/night', badge: 'SHORTLET', icon: 'calendar', actionLabel: 'Book' },
          { title: 'Weekend Stay Package', subtitle: 'Fri–Sun stay with late check-out', priceOrMeta: '₦145,000', badge: 'PACKAGE', icon: 'shield', actionLabel: 'Book' },
        ],
        primaryCtaLabel: 'Reserve Your Stay',
        mobileScreen: {
          title: 'GUEST CHECK-IN PASS',
          statusLeft: 'Stay Confirmed',
          statusRight: 'Ready',
          headline: 'Reservation Summary',
          rows: [
            { label: 'Room Type', value: 'Executive Suite (2 Nights)', active: true },
            { label: 'Check-In Date', value: 'Friday · 2:00 PM' },
            { label: 'Booking Code', value: 'RES-4092' },
            { label: 'Directions', value: 'Sent on WhatsApp' },
          ],
          footerStatus: 'Bookings sync straight to your front desk room calendar',
        },
        systemCards: [
          {
            title: 'FRONT DESK APPROVAL',
            description: 'Confirm guest stays, block room dates, and prevent double bookings.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Confirm Stay', 'Hold'],
          },
          {
            title: 'RESERVATION PAYMENTS',
            description: 'Collect upfront room payments via Paystack or verified bank transfer.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'GUEST PASS & REMINDERS',
            description: 'Send check-in codes, Wi-Fi details, and directions automatically.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Instant Check-In Code', 'WhatsApp Directions', 'Occupancy Tally'],
          },
        ],
      };

    case 'estate_gate':
      return {
        archetype: 'workspace_portal',
        palette: 'forest_emerald',
        tagline: 'Timed Visitor Codes & Gate Verification',
        brandSubtitle: 'ESTATE SECURITY & ACCESS CONTROL',
        statusBadge: 'Gate Live',
        pillars: [
          { title: 'Timed Visitor Codes', subtitle: 'Generate 6-Digit Entry Passes', tone: 'primary' },
          { title: 'Security Gate Desk', subtitle: 'Guard Scan & Plate Number Log', tone: 'accent' },
          { title: 'Resident & Levy Gate', subtitle: 'Auto-Pause Unpaid Accounts', tone: 'green' },
        ],
        sidebarItems: ['Gate Desk', 'Visitor Codes', 'Residents', 'Service Charge', 'Logs', 'Admin'],
        topActionLabel: '+ New Gate Pass',
        heroHeadline: (b, city) =>
          `${b}${city ? ` (${city})` : ''} — Timed Visitor Codes, Guard Verification & Resident Access`,
        heroTags: ['6-Digit Timed Codes', 'Guard Gate Scan', 'Service Charge Sync'],
        modeLabel: 'Estate Access Modules',
        modeTabs: ['Visitor Codes', 'Guard Desk', 'Residents', 'Service Charge'],
        subFilters: ['Active Passes', 'Gate Logs'],
        tiles: [
          { title: 'Generate Visitor Pass', subtitle: 'Create timed 6-digit entry codes', priceOrMeta: '2h / 24h', badge: 'RESIDENT', icon: 'shield', actionLabel: 'Create' },
          { title: 'Guard Code Check', subtitle: 'Verify pass & log plate numbers', priceOrMeta: 'Gate Android', badge: 'LIVE', icon: 'check', actionLabel: 'Verify' },
          { title: 'Resident Directory', subtitle: 'Approve households & dependents', priceOrMeta: 'Verified', badge: 'ACCESS', icon: 'users', actionLabel: 'Open' },
          { title: 'Service Charge Status', subtitle: 'Auto-pause overdue gate access', priceOrMeta: 'Synced', badge: 'BILLING', icon: 'wallet', actionLabel: 'Check' },
        ],
        primaryCtaLabel: 'Open Gate-Pass Portal',
        mobileScreen: {
          title: 'ESTATE GATE MOBILE VIEW',
          statusLeft: 'Gate Pass',
          statusRight: 'Active',
          headline: 'Visitor Entry Pass',
          rows: [
            { label: 'Pass Code', value: '482910 (2h)', active: true },
            { label: 'Resident Unit', value: 'Block B, Plot 14' },
            { label: 'Guard Verification', value: 'Gate 1 Logged' },
            { label: 'Service Charge', value: 'Cleared' },
          ],
          footerStatus: 'Guards verify timed codes live from any Android phone at the gate',
        },
        systemCards: [
          {
            title: 'RESIDENT & GUARD GATE',
            description: 'Approve resident accounts and auto-suspend access when service charges are overdue.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Suspend'],
          },
          {
            title: 'SERVICE CHARGE & LEVIES',
            description: 'Collect estate service charges via Paystack or verify bank transfer receipts.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'GATE ENTRY LOGS',
            description: 'Log every visitor entry, guard verification, and account deactivation automatically.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Timed Code Expiry', 'Guard Plate-Number Log', 'Overdue Auto-Pause'],
          },
        ],
      };

    case 'ajo_thrift':
      return {
        archetype: 'workspace_portal',
        palette: 'navy_gold',
        tagline: 'Rotation Cycle, Contributions & Dual Sign-Off',
        brandSubtitle: 'COOPERATIVE THRIFT & PAYOUT LEDGER',
        statusBadge: 'Cycle Active',
        pillars: [
          { title: 'Rotation Cycle', subtitle: 'Fixed Slots & Payout Order', tone: 'primary' },
          { title: 'Dual Sign-Off', subtitle: 'Treasurer & Executive Approval', tone: 'accent' },
          { title: 'Member Ledger', subtitle: 'Verified Contribution History', tone: 'green' },
        ],
        sidebarItems: ['Overview', 'Rotation', 'Contributions', 'Payout Queue', 'Sign-Offs', 'Admin'],
        topActionLabel: '+ Log Deposit',
        heroHeadline: (b, city) =>
          `${b}${city ? ` (${city})` : ''} — Transparent Thrift Contributions, Rotation Slots & Dual Sign-Off`,
        heroTags: ['Rotation Cycle', 'Dual Exec Sign-Off', 'Audit Ledger'],
        modeLabel: 'Thrift & Payout Modules',
        modeTabs: ['Rotation', 'Contributions', 'Payout Queue', 'Ledger'],
        subFilters: ['Current Cycle', 'Completed'],
        tiles: [
          { title: 'Rotation Schedule', subtitle: 'View member payout slots & dates', priceOrMeta: 'Live Order', badge: 'CYCLE', icon: 'calendar', actionLabel: 'View' },
          { title: 'Member Contributions', subtitle: 'Record weekly or monthly deposits', priceOrMeta: 'Verified', badge: 'THRIFT', icon: 'wallet', actionLabel: 'Log' },
          { title: 'Dual Sign-Off Desk', subtitle: 'Treasurer + Executive payout check', priceOrMeta: '2-Key Gate', badge: 'REQUIRED', icon: 'shield', actionLabel: 'Approve' },
          { title: 'Payout Queue', subtitle: 'Track cleared & pending disbursements', priceOrMeta: 'Audit Log', badge: 'LEDGER', icon: 'chart', actionLabel: 'Open' },
        ],
        primaryCtaLabel: 'Open Cooperative Ledger',
        mobileScreen: {
          title: 'MEMBER THRIFT PASSBOOK',
          statusLeft: 'Cycle #4',
          statusRight: 'Active',
          headline: 'Contribution & Slot Status',
          rows: [
            { label: 'Monthly Thrift', value: '₦50,000', active: true },
            { label: 'Payout Slot', value: '#7 of 12' },
            { label: 'Treasurer Check', value: 'Verified' },
            { label: 'Exec Sign-Off', value: '2 of 2 Ready' },
          ],
          footerStatus: 'Every contribution and payout release requires dual executive sign-off',
        },
        systemCards: [
          {
            title: 'DUAL TREASURER SIGN-OFF',
            description: 'Require both Treasurer and Second Executive sign-off before releasing any payout.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Hold'],
          },
          {
            title: 'CONTRIBUTION COLLECTION',
            description: 'Collect cycle contributions via Paystack or verify member bank transfer receipts.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'PAYOUT QUEUE & LEDGER',
            description: 'Track every member deposit, payout slot, and signed release in one audit sheet.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Rotation Order Lock', 'Contribution Receipts', 'Export Audit Sheet'],
          },
        ],
      };

    case 'mosque_islamic':
      return {
        archetype: 'workspace_portal',
        palette: 'forest_emerald',
        tagline: 'Masjid Programs, Prayer Times & Updates',
        brandSubtitle: 'MASJID & ISLAMIC COMMUNITY PORTAL',
        statusBadge: 'Community Live',
        pillars: [
          { title: 'Prayer & Times', subtitle: 'Daily Salah & Jumuah Updates', tone: 'primary' },
          { title: 'Programs & Hub', subtitle: 'Classes, Lectures & Notices', tone: 'accent' },
          { title: 'Admin Directory', subtitle: 'Manage Members & Welfare', tone: 'green' },
        ],
        sidebarItems: ['Home', 'Notices', 'Programs', 'Lectures', 'Groups', 'Admin'],
        topActionLabel: 'Join Community',
        heroHeadline: (b, city) =>
          `Stay Connected With ${b}${city ? ` in ${city}` : ''} — Prayer Times, Programs & Notices`,
        heroTags: ['Daily Prayer Times', 'Community Notices', 'Mobile Friendly'],
        modeLabel: 'Community Sections',
        modeTabs: ['Programs', 'Lectures', 'Groups', 'Resources'],
        subFilters: ['This Week', 'Open Classes'],
        tiles: [
          { title: 'Jumuah & Programs', subtitle: 'Weekly schedules & venue updates', priceOrMeta: 'Fri · 1:30 PM', badge: 'LIVE', icon: 'calendar', actionLabel: 'View' },
          { title: 'Audio Lectures', subtitle: 'Tafsir & talks playable on phone', priceOrMeta: 'Archive', badge: 'UPDATED', icon: 'book', actionLabel: 'Listen' },
          { title: 'Classes & Groups', subtitle: 'Join study circles & youth groups', priceOrMeta: 'Open Now', badge: 'JOIN', icon: 'users', actionLabel: 'Join' },
          { title: 'Community Support', subtitle: 'Submit welfare or counseling notes', priceOrMeta: 'Private', badge: 'DIRECT', icon: 'heart', actionLabel: 'Send' },
        ],
        primaryCtaLabel: 'Open Community Portal',
        mobileScreen: {
          title: 'COMMUNITY MOBILE VIEW',
          statusLeft: 'Weekly Update',
          statusRight: 'Active',
          headline: 'Upcoming Program',
          rows: [
            { label: 'Next Program', value: 'Jumuah · Friday 1:30 PM', active: true },
            { label: 'Location', value: 'Main Masjid Hall' },
            { label: 'Community Alert', value: 'WhatsApp Broadcast' },
            { label: 'Lecture Archive', value: 'Updated Weekly' },
          ],
          footerStatus: 'Updates publish straight from Admin Desk to member phones',
        },
        systemCards: [
          {
            title: 'MEMBER & GROUP APPROVAL',
            description: 'Approve new member sign-ups, classes, and welfare requests cleanly.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Hold'],
          },
          {
            title: 'ZAKAT & PROJECT SUPPORT',
            description: 'Optional online Paystack support or verified bank transfer records.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'BROADCAST & RECORDS',
            description: 'Send WhatsApp notices and keep a clean searchable member directory.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Member Directory', 'WhatsApp Broadcasts', 'Post Updates Anytime'],
          },
        ],
      };

    case 'secular_org':
      return {
        archetype: 'workspace_portal',
        palette: 'navy_gold',
        tagline: 'Member Directory, Meetings & Projects',
        brandSubtitle: 'ASSOCIATION & MEMBER PORTAL',
        statusBadge: 'Portal Live',
        pillars: [
          { title: 'Member Hub', subtitle: 'Verified Directory & Profiles', tone: 'primary' },
          { title: 'Meetings & Votes', subtitle: 'Minutes, Attendance & Alerts', tone: 'accent' },
          { title: 'Project Tracker', subtitle: 'Transparent Reports & Logs', tone: 'green' },
        ],
        sidebarItems: ['Home', 'Notices', 'Meetings', 'Projects', 'Members', 'Admin'],
        topActionLabel: 'Member Sign-In',
        heroHeadline: (b, city) =>
          `${b}${city ? ` (${city})` : ''} — Coordinate Members, Meetings & Projects in One Place`,
        heroTags: ['Verified Directory', 'Meeting Alerts', 'Transparent Reports'],
        modeLabel: 'Association Modules',
        modeTabs: ['Meetings', 'Projects', 'Directory', 'Reports'],
        subFilters: ['Active', 'All Members'],
        tiles: [
          { title: 'Upcoming Meetings', subtitle: 'Agendas, venues & RSVP check-in', priceOrMeta: 'This Month', badge: 'LIVE', icon: 'calendar', actionLabel: 'RSVP' },
          { title: 'Minutes & Circulars', subtitle: 'Read official updates on phone', priceOrMeta: 'Archive', badge: 'OFFICIAL', icon: 'file', actionLabel: 'Open' },
          { title: 'Active Projects', subtitle: 'Follow milestones & progress logs', priceOrMeta: 'Live Track', badge: 'OPEN', icon: 'chart', actionLabel: 'Track' },
          { title: 'Member Directory', subtitle: 'Connect with verified members', priceOrMeta: 'Verified', badge: 'PRIVATE', icon: 'users', actionLabel: 'Browse' },
        ],
        primaryCtaLabel: 'Open Member Portal',
        mobileScreen: {
          title: 'MEMBER MOBILE VIEW',
          statusLeft: 'Official Notice',
          statusRight: 'Active',
          headline: 'General Meeting Update',
          rows: [
            { label: 'Next Meeting', value: 'Saturday · 10:00 AM', active: true },
            { label: 'Venue / Link', value: 'Hall + Online Stream' },
            { label: 'Attendance RSVP', value: '1-Tap Confirm' },
            { label: 'WhatsApp Notice', value: 'Sent to Members' },
          ],
          footerStatus: 'Updates publish straight from Executive Desk to member phones',
        },
        systemCards: [
          {
            title: 'MEMBER APPROVAL GATE',
            description: 'Verify new member registrations and approve committee updates cleanly.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Hold'],
          },
          {
            title: 'DUES & PROJECT LEVIES',
            description: 'Collect annual dues via Paystack or confirm bank transfer receipts.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'BROADCAST & RECORDS',
            description: 'Send WhatsApp notices and export clean attendance and levy sheets.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Attendance & Minutes', 'WhatsApp Broadcasts', 'Export Member Ledger'],
          },
        ],
      };

    case 'agro_factory_fuel':
      return {
        archetype: 'workspace_portal',
        palette: 'navy_gold',
        tagline: 'Daily Production, Stock & Shift Tracker',
        brandSubtitle: 'OPERATIONS, STOCK & SHIFT CONTROL',
        statusBadge: 'Live Sync',
        pillars: [
          { title: 'Daily Output', subtitle: 'Log Production, Bags or Liters', tone: 'primary' },
          { title: 'Stock & Shift', subtitle: 'Stop Leakage & Missing Stock', tone: 'accent' },
          { title: 'Owner Reports', subtitle: 'Live Profit & PDF Exports', tone: 'green' },
        ],
        sidebarItems: ['Dashboard', 'Daily Log', 'Stock', 'Shifts', 'Reports', 'Admin'],
        topActionLabel: '+ Log Shift',
        heroHeadline: (b, city) =>
          `${b}${city ? ` (${city})` : ''} — Real-Time Daily Output, Stock Control & Shift Reports`,
        heroTags: ['Zero Missing Stock', 'Staff Role Lock', 'PDF & Excel Export'],
        modeLabel: 'Operations Modules',
        modeTabs: ['Daily Output', 'Stock & Feed', 'Shifts & Vans', 'Reports'],
        subFilters: ['Today', 'This Month'],
        tiles: [
          { title: 'Daily Output Tally', subtitle: 'Log units produced, sold or dispensed', priceOrMeta: 'Live Sync', badge: 'ACTIVE', icon: 'chart', actionLabel: 'Log' },
          { title: 'Raw Stock & Supplies', subtitle: 'Low-stock alerts before you run out', priceOrMeta: 'Auto Track', badge: 'STOCK', icon: 'calc', actionLabel: 'Check' },
          { title: 'Shift & Driver Log', subtitle: 'Track attendants and driver returns', priceOrMeta: 'Verified', badge: 'SHIFTS', icon: 'truck', actionLabel: 'Open' },
          { title: 'Profit & Loss PDF', subtitle: 'Daily net revenue & expense summary', priceOrMeta: '1-Click PDF', badge: 'EXPORT', icon: 'file', actionLabel: 'Export' },
        ],
        primaryCtaLabel: 'Open Operations Desk',
        mobileScreen: {
          title: 'OWNER LIVE SUMMARY',
          statusLeft: 'Today Tally',
          statusRight: 'Synced',
          headline: 'Daily Operations Snapshot',
          rows: [
            { label: 'Today Output / Sales', value: 'Logged Live', active: true },
            { label: 'Stock Balance', value: 'Verified · No Shortage' },
            { label: 'Shift Handover', value: '2 Shifts Cleared' },
            { label: 'Owner PDF Report', value: 'Ready on Phone' },
          ],
          footerStatus: 'Owner checks live numbers on phone while staff log shifts',
        },
        systemCards: [
          {
            title: 'OWNER APPROVAL GATE',
            description: 'Approve stock restocks, expenses, and shift handovers from your phone.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Flag'],
          },
          {
            title: 'SALES & SETTLEMENT',
            description: 'Log Paystack sales or verify customer bank transfer receipts cleanly.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'AUDIT TRAIL & EXPORTS',
            description: 'Every shift edit is time-stamped by staff name, exportable anytime.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Daily Profit PDF', 'Excel / CSV Backup', 'Staff Role Permissions'],
          },
        ],
      };

    case 'pos_fx_finance':
      return {
        archetype: 'workspace_portal',
        palette: 'navy_gold',
        tagline: 'Cash Float, Terminals & Reconciliation',
        brandSubtitle: 'CASH FLOAT & RECONCILIATION SUITE',
        statusBadge: 'Ledger Live',
        pillars: [
          { title: 'Float Control', subtitle: 'Opening & Closing Cash Tally', tone: 'primary' },
          { title: 'Zero Discrepancy', subtitle: 'Instant Agent Reconciliation', tone: 'accent' },
          { title: 'Audit Ready', subtitle: 'Export Daily Profit & Sheets', tone: 'green' },
        ],
        sidebarItems: ['Dashboard', 'Cash Float', 'Terminals', 'Agents', 'Reports'],
        topActionLabel: '+ Log Float',
        heroHeadline: (b, city) =>
          `${b}${city ? ` (${city})` : ''} — Track Cash Float, Terminals & Daily Profit Without Errors`,
        heroTags: ['Zero Missing Cash', 'Agent Audit Log', 'Instant Reconciliation'],
        modeLabel: 'Finance Control Modules',
        modeTabs: ['Overview', 'Cash & Float', 'Agents / Rates', 'Reports'],
        subFilters: ['Today', 'This Week'],
        tiles: [
          { title: 'Opening & Closing Float', subtitle: 'Record cash & bank balances daily', priceOrMeta: 'Live Sync', badge: 'CORE', icon: 'wallet', actionLabel: 'Open' },
          { title: 'Terminal / Rate Log', subtitle: 'Track charges, volumes & live rates', priceOrMeta: 'Auto Calc', badge: 'LIVE', icon: 'calc', actionLabel: 'Log' },
          { title: 'Agent Settlement', subtitle: 'Compare expected vs actual cash', priceOrMeta: 'Zero Error', badge: 'AUDIT', icon: 'shield', actionLabel: 'Check' },
          { title: 'Daily Profit Sheet', subtitle: 'Net commission & expense export', priceOrMeta: 'PDF / CSV', badge: 'EXPORT', icon: 'file', actionLabel: 'Export' },
        ],
        primaryCtaLabel: 'Open Reconciliation Desk',
        mobileScreen: {
          title: 'OWNER FLOAT SUMMARY',
          statusLeft: 'Daily Balance',
          statusRight: 'Matched',
          headline: 'End-of-Day Reconciliation',
          rows: [
            { label: 'Opening Float', value: '₦1,250,000', active: true },
            { label: 'Cash + Bank Total', value: '₦1,284,500' },
            { label: 'Net Commission', value: '₦34,500 Today' },
            { label: 'Discrepancy Check', value: '₦0 · Balanced' },
          ],
          footerStatus: 'Owner views every agent terminal balance live on phone',
        },
        systemCards: [
          {
            title: 'AGENT CLOSING APPROVAL',
            description: 'Verify each agent closing float and flag shortages immediately.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve Close', 'Flag'],
          },
          {
            title: 'SETTLEMENT TRACKING',
            description: 'Match Paystack settlements and manual bank transfers in one ledger.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'PERMANENT AUDIT LOG',
            description: 'Every float entry is stamped with agent name and timestamp.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Daily Profit PDF', 'Excel / CSV Export', 'Agent Role Lock'],
          },
        ],
      };

    case 'laundry_clean':
      return {
        archetype: 'service_booking',
        palette: 'forest_emerald',
        tagline: 'Laundry Pickup, Cleaning & Live Status',
        brandSubtitle: 'LAUNDRY & CLEANING BOOKING SYSTEM',
        statusBadge: 'Pickup Open',
        pillars: [
          { title: 'Fast Pickup', subtitle: 'Schedule Doorstep Collection', tone: 'primary' },
          { title: 'Live Tracking', subtitle: 'Washed, Ironed & Ready Alerts', tone: 'accent' },
          { title: 'Owner Control', subtitle: 'Manage Orders & Riders Live', tone: 'green' },
        ],
        sidebarItems: ['Packages', 'Book Pickup', 'Track', 'Prices', 'Admin'],
        topActionLabel: 'Book Pickup',
        heroHeadline: (b, city) =>
          `Schedule Laundry & Cleaning Pickup on ${b}${city ? ` in ${city}` : ''} With Live Updates`,
        heroTags: ['Doorstep Pickup', 'WhatsApp Ready Alerts', 'Clear Per-Item Pricing'],
        modeLabel: 'Wash & Cleaning Packages',
        modeTabs: ['Wash & Fold', 'Dry Clean', 'Express 24h', 'Home Clean'],
        subFilters: ['Pickup Today', 'Express'],
        tiles: [
          { title: 'Wash, Iron & Fold', subtitle: 'Everyday clothes pressed & bagged', priceOrMeta: '₦6,500', badge: 'POPULAR', icon: 'bag', actionLabel: 'Book' },
          { title: 'Suits & Native Dry Clean', subtitle: 'Delicate care for agbada & suits', priceOrMeta: '₦4,500', badge: 'CARE', icon: 'shield', actionLabel: 'Book' },
          { title: '24-Hour Express Wash', subtitle: 'Same-day pickup, next-day return', priceOrMeta: '₦9,500', badge: 'FAST', icon: 'bolt', actionLabel: 'Book' },
          { title: 'Deep Home / Office Clean', subtitle: 'Scheduled cleaning crew visit', priceOrMeta: '₦25,000', badge: 'CREW', icon: 'home', actionLabel: 'Book' },
        ],
        primaryCtaLabel: 'Schedule Pickup Slot',
        mobileScreen: {
          title: 'ORDER STATUS TRACKER',
          statusLeft: 'Pickup Booked',
          statusRight: 'In Wash',
          headline: 'Order #LD-204 Progress',
          rows: [
            { label: 'Current Stage', value: 'Ironing & Packaging', active: true },
            { label: 'Return Slot', value: 'Tomorrow · 4:00 PM' },
            { label: 'Item Count', value: '12 Pieces Tagged' },
            { label: 'WhatsApp Alert', value: 'Sent When Ready' },
          ],
          footerStatus: 'Status updates sync straight from workshop to customer phone',
        },
        systemCards: [
          {
            title: 'ORDER & DISPATCH DESK',
            description: 'Confirm pickups, update wash stages, and assign return delivery.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Accept Pickup', 'Reschedule'],
          },
          {
            title: 'ORDER PAYMENTS',
            description: 'Collect Paystack checkout or verify customer bank transfer receipts.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'ITEM TAGS & ALERTS',
            description: 'Tag every garment cleanly and notify customers the moment it is ready.',
            kind: 'checklist',
            accent: 'accent',
            items: ['WhatsApp Ready Alerts', 'Garment Tag Count', 'Edit Prices Anytime'],
          },
        ],
      };

    case 'auto_mechanic':
      return {
        archetype: 'service_booking',
        palette: 'royal_amber',
        tagline: 'Auto Repair, Diagnostics & Roadside Rescue',
        brandSubtitle: 'AUTO WORKSHOP & ROADSIDE RESCUE',
        statusBadge: 'Mechanics Live',
        pillars: [
          { title: 'Fast Rescue', subtitle: 'Book Roadside or Workshop Bay', tone: 'primary' },
          { title: 'Clear Quotes', subtitle: 'Approve Repair Cost Before Work', tone: 'accent' },
          { title: 'Vehicle History', subtitle: 'Saved Diagnostics & Service Log', tone: 'green' },
        ],
        sidebarItems: ['Services', 'Rescue', 'Job Status', 'History', 'Admin'],
        topActionLabel: 'Book Mechanic',
        heroHeadline: (b, city) =>
          `Book Verified Mechanics & Roadside Rescue on ${b}${city ? ` in ${city}` : ''} Fast`,
        heroTags: ['Computer Diagnostics', 'Transparent Quotes', 'Roadside Dispatch'],
        modeLabel: 'Auto Services & Rescue',
        modeTabs: ['Diagnostics', 'Servicing', 'Roadside', 'AC & Brakes'],
        subFilters: ['Available Now', 'Mobile Tech'],
        tiles: [
          { title: 'Computer Diagnostics', subtitle: 'Full OBD scan & fault report', priceOrMeta: '₦10,000', badge: 'SCAN', icon: 'bolt', actionLabel: 'Book' },
          { title: 'Full Engine Service', subtitle: 'Oil, filters, plugs & 20-point check', priceOrMeta: '₦28,000', badge: 'POPULAR', icon: 'shield', actionLabel: 'Book' },
          { title: 'Roadside Breakdown Tow', subtitle: 'Emergency mechanic or tow truck', priceOrMeta: '₦20,000', badge: 'URGENT', icon: 'truck', actionLabel: 'Request' },
          { title: 'Brakes, AC & Suspension', subtitle: 'Inspection + upfront parts quote', priceOrMeta: 'Quote', badge: 'WORKSHOP', icon: 'calc', actionLabel: 'Book' },
        ],
        primaryCtaLabel: 'Request Mechanic / Bay',
        mobileScreen: {
          title: 'VEHICLE JOB CARD',
          statusLeft: 'Repair Status',
          statusRight: 'Active',
          headline: 'Toyota Camry · Job #412',
          rows: [
            { label: 'Assigned Tech', value: 'Lead Diagnostic Bay', active: true },
            { label: 'Repair Quote', value: 'Approved by Owner' },
            { label: 'Estimated Ready', value: 'Today · 5:00 PM' },
            { label: 'WhatsApp Update', value: 'Sent Automatically' },
          ],
          footerStatus: 'Job cards and repair quotes sync live to your workshop desk',
        },
        systemCards: [
          {
            title: 'JOB & QUOTE APPROVAL',
            description: 'Accept incoming bookings, assign bays, and get quote sign-off fast.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Accept Job', 'Reschedule'],
          },
          {
            title: 'REPAIR PAYMENTS',
            description: 'Accept Paystack checkout or verify customer bank transfer receipts.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'VEHICLE SERVICE LOGS',
            description: 'Save plate numbers, past repairs, and send next-service reminders.',
            kind: 'checklist',
            accent: 'accent',
            items: ['WhatsApp Job Alerts', 'Vehicle History Card', 'Parts & Labor Tally'],
          },
        ],
      };

    case 'tailor_fashion':
      return {
        archetype: 'service_booking',
        palette: 'crimson_slate',
        tagline: 'Bespoke Measurements & Outfit Tracker',
        brandSubtitle: 'BESPOKE TAILORING & ORDER SYSTEM',
        statusBadge: 'Booking Open',
        pillars: [
          { title: 'Digital Sizing', subtitle: 'Save Client Measurements Safe', tone: 'primary' },
          { title: 'Style Catalog', subtitle: 'Pick Outfits & Delivery Dates', tone: 'accent' },
          { title: 'Zero Missed Dates', subtitle: 'Sewing Stage & Pickup Alerts', tone: 'green' },
        ],
        sidebarItems: ['Styles', 'Book Fit', 'Sizing', 'Orders', 'Admin'],
        topActionLabel: 'New Order',
        heroHeadline: (b, city) =>
          `Book Bespoke Outfits & Track Sewing Progress on ${b}${city ? ` in ${city}` : ''}`,
        heroTags: ['Saved Measurements', 'Delivery Date Lock', 'WhatsApp Fitting Alerts'],
        modeLabel: 'Bespoke Outfit Options',
        modeTabs: ['Agbada & Native', 'Suits', 'Aso-Ebi', 'Alterations'],
        subFilters: ['Express Slot', 'Book Fitting'],
        tiles: [
          { title: 'Bespoke Agbada Set', subtitle: '3-piece tailored with embroidery', priceOrMeta: '₦65,000', badge: 'SIGNATURE', icon: 'bag', actionLabel: 'Order' },
          { title: 'Senator / Kaftan Wear', subtitle: 'Clean custom cut & quick delivery', priceOrMeta: '₦28,000', badge: 'POPULAR', icon: 'heart', actionLabel: 'Order' },
          { title: 'Group / Aso-Ebi Batch', subtitle: 'Track multiple client sizes easily', priceOrMeta: 'Custom', badge: 'GROUP', icon: 'users', actionLabel: 'Request' },
          { title: 'Book Measurement Slot', subtitle: 'In-studio or doorstep fitting visit', priceOrMeta: '30 Mins', badge: 'FITTING', icon: 'calendar', actionLabel: 'Book' },
        ],
        primaryCtaLabel: 'Start Bespoke Order',
        mobileScreen: {
          title: 'OUTFIT ORDER TRACKER',
          statusLeft: 'Sewing Stage',
          statusRight: 'On Time',
          headline: 'Order #ST-108 · Ready Fri',
          rows: [
            { label: 'Measurements', value: 'Saved on Client Card', active: true },
            { label: 'Current Stage', value: 'Finishing & Pressing' },
            { label: 'Fitting / Pickup', value: 'Friday · 3:00 PM' },
            { label: 'WhatsApp Notice', value: 'Sent Automatically' },
          ],
          footerStatus: 'Client sizes and deadlines stay synced on your studio phone',
        },
        systemCards: [
          {
            title: 'ORDER & SLOT APPROVAL',
            description: 'Confirm sewing deadlines, cap weekly orders, and avoid rush clashes.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Accept Order', 'Adjust Date'],
          },
          {
            title: 'DEPOSIT & BALANCE PAY',
            description: 'Collect upfront sewing deposits via Paystack or bank transfer.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'CLIENT SIZING VAULT',
            description: 'Keep every measurement card, fabric photo, and pickup alert safe.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Saved Size Cards', 'WhatsApp Ready Alerts', 'Balance Due Tracker'],
          },
        ],
      };

    case 'artisan_trade':
      return {
        archetype: 'service_booking',
        palette: 'royal_amber',
        tagline: 'Verified Technicians & Job Booking Desk',
        brandSubtitle: 'TECHNICAL SERVICES & JOB SCHEDULER',
        statusBadge: 'Techs Available',
        pillars: [
          { title: 'Fast Job Booking', subtitle: 'Pick Service, Date & Address', tone: 'primary' },
          { title: 'Clear Quotes', subtitle: 'Upfront Rates & Job Updates', tone: 'accent' },
          { title: 'Owner Dispatch', subtitle: 'Assign Staff From Your Phone', tone: 'green' },
        ],
        sidebarItems: ['Services', 'Book Job', 'Rates', 'Status', 'Admin'],
        topActionLabel: 'Book Service',
        heroHeadline: (b, city) =>
          `Book Trusted ${b} Services${city ? ` in ${city}` : ''} — Fast Quotes & Confirmed Slots`,
        heroTags: ['Verified Pros', 'Clear Upfront Rates', 'WhatsApp Job Updates'],
        modeLabel: 'Available Services',
        modeTabs: ['Popular Jobs', 'Express Call', 'Packages', 'Custom'],
        subFilters: ['Open Today', 'Instant Confirm'],
        tiles: [
          { title: 'Standard Service Call', subtitle: 'Inspection & quick fix on site', priceOrMeta: '₦12,000', badge: 'POPULAR', icon: 'bolt', actionLabel: 'Book' },
          { title: 'Full Installation / Job', subtitle: 'Complete setup with warranty', priceOrMeta: '₦35,000', badge: 'COMPLETE', icon: 'shield', actionLabel: 'Book' },
          { title: 'Scheduled Maintenance', subtitle: 'Routine check for home or office', priceOrMeta: '₦18,000', badge: 'ROUTINE', icon: 'calendar', actionLabel: 'Book' },
          { title: 'Custom Project Quote', subtitle: 'Upload photo & get exact quote', priceOrMeta: 'Direct', badge: 'QUOTE', icon: 'file', actionLabel: 'Request' },
        ],
        primaryCtaLabel: 'Confirm Service Slot',
        mobileScreen: {
          title: 'JOB TICKET SUMMARY',
          statusLeft: 'Job Confirmed',
          statusRight: 'Assigned',
          headline: 'Technician Scheduled',
          rows: [
            { label: 'Service Type', value: 'Standard Service Call', active: true },
            { label: 'Visit Window', value: 'Tomorrow · 10:00 AM' },
            { label: 'Assigned Pro', value: 'Verified Team Member' },
            { label: 'WhatsApp Alert', value: 'Sent to Customer' },
          ],
          footerStatus: 'Job tickets sync straight to your phone dispatch desk',
        },
        systemCards: [
          {
            title: 'JOB & STAFF ASSIGNMENT',
            description: 'Accept bookings, assign technicians, and track completion live.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Accept Job', 'Reschedule'],
          },
          {
            title: 'DEPOSITS & BILLING',
            description: 'Collect Paystack checkout or verify bank transfer receipts fast.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'CLIENT & JOB RECORDS',
            description: 'Save client addresses, job photos, and send automatic alerts.',
            kind: 'checklist',
            accent: 'accent',
            items: ['WhatsApp Job Alerts', 'Saved Client Notes', 'Edit Rates Anytime'],
          },
        ],
      };

    case 'custom_agro_factory':
      return {
        archetype: 'service_booking',
        palette: 'forest_emerald',
        tagline: 'Agro Operations, Booking & Supply Platform',
        brandSubtitle: 'AGRO & FIELD OPERATIONS SYSTEM',
        statusBadge: 'System Live',
        pillars: [
          { title: 'Field Ready', subtitle: 'Fast Mobile Access Anywhere', tone: 'primary' },
          { title: 'Live Bookings', subtitle: 'Schedule Equipment & Supply', tone: 'accent' },
          { title: 'Owner Ledger', subtitle: 'Track Output & Revenue Live', tone: 'green' },
        ],
        sidebarItems: ['Home', 'Book Slot', 'Tracker', 'Records', 'Admin'],
        topActionLabel: 'New Request',
        heroHeadline: (b, city) =>
          `${b}${city ? ` (${city})` : ''} — Book Resources, Track Operations & Manage Records`,
        heroTags: ['Mobile Friendly', 'Live Slot Booking', 'Owner Ledger Sync'],
        modeLabel: 'Operations & Booking',
        modeTabs: ['Book / Hire', 'Active Jobs', 'Inventory', 'Reports'],
        subFilters: ['Available', 'Scheduled'],
        tiles: [
          { title: 'Schedule & Booking', subtitle: 'Reserve dates, units or equipment', priceOrMeta: 'Live Dates', badge: 'CORE', icon: 'calendar', actionLabel: 'Book' },
          { title: 'Output & Stock Log', subtitle: 'Record daily harvest, bags or stock', priceOrMeta: 'Real-Time', badge: 'LIVE', icon: 'chart', actionLabel: 'Log' },
          { title: 'Dispatch & Pickup', subtitle: 'Assign drivers and confirm drops', priceOrMeta: 'Tracked', badge: 'FIELD', icon: 'truck', actionLabel: 'Track' },
          { title: 'Revenue & Expense PDF', subtitle: 'Clear farm/factory summary sheet', priceOrMeta: '1-Click PDF', badge: 'EXPORT', icon: 'file', actionLabel: 'Export' },
        ],
        primaryCtaLabel: 'Open Operations Flow',
        mobileScreen: {
          title: 'LIVE FIELD VIEW',
          statusLeft: 'Active Request',
          statusRight: 'Synced',
          headline: 'Scheduled Field Booking',
          rows: [
            { label: 'Booking Status', value: 'Confirmed Live', active: true },
            { label: 'Assigned Unit', value: 'Ready for Dispatch' },
            { label: 'WhatsApp Alert', value: 'Sent to Coordinator' },
            { label: 'Cloud Record', value: 'Saved Safely' },
          ],
          footerStatus: 'Synced live between field users and your Admin Dashboard',
        },
        systemCards: [
          {
            title: 'ADMIN APPROVAL GATE',
            description: 'Approve bookings, assign available units, and keep full control.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Hold'],
          },
          {
            title: 'PAYMENTS & DEPOSITS',
            description: 'Support online Paystack checkout or manual bank transfer verification.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'RECORDS & INSTANT ALERTS',
            description: 'Automatic WhatsApp notices, permanent logs, and PDF reports.',
            kind: 'checklist',
            accent: 'accent',
            items: ['WhatsApp Alerts', 'Cloud Backup Ledger', 'Exportable Reports'],
          },
        ],
      };

    case 'custom_wholesale_b2b':
      return {
        archetype: 'marketplace_store',
        palette: 'orange_charcoal',
        tagline: 'Wholesale Catalog, Bulk Cart & Waybills',
        brandSubtitle: 'WHOLESALE & BULK SUPPLY PORTAL',
        statusBadge: 'Wholesale Live',
        pillars: [
          { title: 'Bulk Pricing', subtitle: 'Carton, Bag & Tier Discounts', tone: 'primary' },
          { title: 'Fast Waybills', subtitle: 'Track Bulk Dispatch & Receipts', tone: 'accent' },
          { title: 'Buyer Control', subtitle: 'Approve Resellers & Orders Live', tone: 'green' },
        ],
        sidebarItems: ['Catalog', 'Bulk Deals', 'Waybills', 'Resellers', 'Orders'],
        topActionLabel: 'Bulk Order',
        heroHeadline: (b, city) =>
          `Order Wholesale Stock Direct on ${b}${city ? ` in ${city}` : ''} With Bulk Pricing`,
        heroTags: ['Tiered Bulk Prices', 'Waybill Tracking', 'Direct WhatsApp'],
        modeLabel: 'Wholesale Categories',
        modeTabs: ['Cartons', 'Bags / Bulk', 'Pre-Order', 'Top Deals'],
        subFilters: ['In Stock', 'MOQ Ready'],
        tiles: [
          { title: 'Bulk Price Tiers', subtitle: 'Auto discounts on 10+ units', priceOrMeta: 'Wholesale', badge: 'BULK', icon: 'bag', actionLabel: 'Order' },
          { title: 'Carton & Bag Cart', subtitle: 'Fast multi-item reseller checkout', priceOrMeta: 'Instant', badge: 'FAST', icon: 'cart', actionLabel: 'Open' },
          { title: 'Waybill & Dispatch', subtitle: 'Attach park waybill & driver contact', priceOrMeta: 'Tracked', badge: 'DISPATCH', icon: 'truck', actionLabel: 'Track' },
          { title: 'Distributor Portal', subtitle: 'Saved reorder history & invoices', priceOrMeta: 'PDF Slip', badge: 'B2B', icon: 'file', actionLabel: 'View' },
        ],
        primaryCtaLabel: 'Start Wholesale Order',
        mobileScreen: {
          title: 'WHOLESALE ORDER VIEW',
          statusLeft: 'Bulk Cart',
          statusRight: 'Verified',
          headline: 'Reseller Order Summary',
          rows: [
            { label: 'Order Volume', value: '20 Units · Bulk Tier', active: true },
            { label: 'Dispatch Mode', value: 'Interstate Waybill' },
            { label: 'Invoice Slip', value: 'Auto-Generated PDF' },
            { label: 'WhatsApp Desk', value: 'Synced to Owner' },
          ],
          footerStatus: 'Works smoothly for resellers on phones and office laptops',
        },
        systemCards: [
          {
            title: 'ORDER APPROVAL GATE',
            description: 'Confirm stock availability and approve bulk orders before dispatch.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve Order', 'Hold'],
          },
          {
            title: 'WHOLESALE PAYMENTS',
            description: 'Collect online Paystack checkout or confirm bank transfer receipts.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'WAYBILLS & RESELLER LOG',
            description: 'Keep permanent reseller invoices, waybill numbers, and alerts.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Branded PDF Invoices', 'Waybill Status Alerts', 'Reseller Price List'],
          },
        ],
      };

    case 'custom_community_match':
      return {
        archetype: 'workspace_portal',
        palette: 'navy_gold',
        tagline: 'Verified Community, Matching & Feed Hub',
        brandSubtitle: 'VERIFIED COMMUNITY & MATCHING HUB',
        statusBadge: 'Community Live',
        pillars: [
          { title: 'Verified Users', subtitle: 'Admin-Checked Member Profiles', tone: 'primary' },
          { title: 'Smart Filters', subtitle: 'Find Matches & Posts in Seconds', tone: 'accent' },
          { title: 'Full Moderation', subtitle: 'Approve Posts & Stop Spam', tone: 'green' },
        ],
        sidebarItems: ['Explore', 'Matches', 'Posts', 'Inbox', 'Admin'],
        topActionLabel: 'Join Now',
        heroHeadline: (b, city) =>
          `${b}${city ? ` (${city})` : ''} — Verified Community, Smart Discovery & Direct Updates`,
        heroTags: ['Admin Moderated', 'Smart Filters', 'Mobile Friendly'],
        modeLabel: 'Community Hub',
        modeTabs: ['Explore', 'Top Picks', 'Saved', 'Messages'],
        subFilters: ['Verified Only', 'Newest'],
        tiles: [
          { title: 'Verified Profiles', subtitle: 'Clean listings checked by admin', priceOrMeta: 'Checked', badge: 'SAFE', icon: 'shield', actionLabel: 'Browse' },
          { title: 'Smart Match & Filter', subtitle: 'Filter by city, interest or topic', priceOrMeta: 'Instant', badge: 'SMART', icon: 'grid', actionLabel: 'Filter' },
          { title: 'Direct Inbox & Alerts', subtitle: 'Connect safely without exposing info', priceOrMeta: 'Private', badge: 'DIRECT', icon: 'users', actionLabel: 'Open' },
          { title: 'Saved & Bookmarks', subtitle: 'Keep top picks and updates handy', priceOrMeta: 'Synced', badge: 'SAVED', icon: 'heart', actionLabel: 'View' },
        ],
        primaryCtaLabel: 'Explore Community Hub',
        mobileScreen: {
          title: 'LIVE MEMBER FEED',
          statusLeft: 'Verified Hub',
          statusRight: 'Active',
          headline: 'New Activity Overview',
          rows: [
            { label: 'Account Status', value: 'Verified Member', active: true },
            { label: 'New Updates', value: '5 Fresh Today' },
            { label: 'Moderation', value: 'Spam-Protected' },
            { label: 'Alerts', value: 'Instant Phone Notice' },
          ],
          footerStatus: 'Owner moderates profiles and posts cleanly from Admin Desk',
        },
        systemCards: [
          {
            title: 'ADMIN MODERATION GATE',
            description: 'Approve new profiles or posts before they appear publicly.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Reject'],
          },
          {
            title: 'MEMBERSHIP & ACCESS',
            description: 'Support Paystack plans or verified bank transfers when needed.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'SAFETY & MEMBER ALERTS',
            description: 'Keep spam out with verification checks and instant updates.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Profile Verification', 'Instant Phone Alerts', 'Member Activity Log'],
          },
        ],
      };

    default:
      return null;
  }
}

function getDomainBlueprintSeed(domain: InstantDomainId, subVariant: InstantSubVariant = 'default'): DomainBlueprintSeed {
  const subSeed = getSubVariantBlueprintSeed(subVariant);
  if (subSeed) return subSeed;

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
        sidebarItems: ['Exam Hub', 'WAEC', 'NECO', 'JAMB', 'School CBT', 'Results'],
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
        sidebarItems: ['Hot Meals', 'Soups', 'Grills', 'Drinks', 'Trays', 'Track'],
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
        sidebarItems: ['Featured', 'Deals', 'Categories', 'New In', 'Verified', 'Orders'],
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
        sidebarItems: ['Flats', 'Lands', 'Shortlets', 'Commercial', 'Estates', 'Viewings'],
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
        sidebarItems: ['Home', 'Notices', 'Events', 'Groups', 'Media', 'Admin'],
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
        sidebarItems: ['Dashboard', 'Entries', 'Payroll', 'Approvals', 'Reports', 'Settings'],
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
        sidebarItems: ['Upcoming', 'Tickets', 'My Pass', 'Schedule', 'Check-In'],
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
        sidebarItems: ['Home', 'Actions', 'Tracker', 'Records', 'Admin'],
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

export function detectPreferredPalette(
  messages: Array<{ role: string; content: string }>,
  currentOrDefault: BlueprintPaletteId
): BlueprintPaletteId | null {
  const userMsgs = messages
    .filter((m) => m.role === 'user' && !OPENING_PRESETS.has(m.content.trim().toLowerCase()))
    .map((m) => m.content.trim())
    .filter(Boolean);

  for (let i = userMsgs.length - 1; i >= 0; i -= 1) {
    const raw = userMsgs[i];
    const lower = raw.toLowerCase();

    // Only react to color words when the user is talking about colors/theme/look or explicitly requesting/rejecting a color
    const hasColorIntent =
      /\b(?:colou?r|theme|palette|look|style|make\s+it|change\s+(?:it\s+)?to|use\s+(?:a\s+)?|prefer|want|like|hate|don'?t\s+(?:want|like)|remove|no\s+(?:red|blue|green|orange|black|yellow|dark))\b/i.test(
        lower
      );
    if (!hasColorIntent) continue;

    // Strip negated color clauses first so "don't want red and black, make it green" matches green cleanly
    const withoutNegations = lower.replace(
      /\b(?:no|not|don'?t\s+(?:want|like|use)|hate|remove|change\s+from|instead\s+of|without)\s+(?:the\s+)?(?:red|crimson|maroon|wine|rose|black|dark|orange|blue|navy|green|emerald|yellow|amber|gold)(?:\s+(?:and|or|&)\s+(?:red|crimson|black|dark|orange|blue|navy|green|yellow|amber|gold))*/gi,
      ' '
    );

    if (/\b(?:green|emerald|mint|forest|teal)\b/i.test(withoutNegations)) return 'forest_emerald';
    if (/\b(?:navy|royal\s+blue|blue\s+and\s+gold|gold\s+and\s+blue)\b/i.test(withoutNegations)) return 'navy_gold';
    if (/\b(?:blue\s+and\s+yellow|blue\s+and\s+amber|amber\s+and\s+blue|royal\s+amber|yellow)\b/i.test(withoutNegations)) {
      return 'royal_amber';
    }
    if (/\b(?:blue)\b/i.test(withoutNegations)) return 'navy_gold';
    if (/\b(?:orange)\b/i.test(withoutNegations)) return 'orange_charcoal';
    if (/\b(?:red|crimson|wine|burgundy|maroon|rose)\b/i.test(withoutNegations)) return 'crimson_slate';

    // Pure rejection without naming a replacement (e.g. "I don't like red and black") -> switch cleanly away
    if (/\b(?:no|not|don'?t\s+(?:want|like|use)|hate|remove)\s+(?:the\s+)?(?:red|crimson|black|dark)\b/i.test(lower)) {
      return currentOrDefault === 'forest_emerald' ? 'navy_gold' : 'forest_emerald';
    }
    if (/\b(?:no|not|don'?t\s+(?:want|like|use)|hate|remove)\s+(?:the\s+)?(?:green|emerald)\b/i.test(lower)) {
      return 'navy_gold';
    }
    if (/\b(?:no|not|don'?t\s+(?:want|like|use)|hate|remove)\s+(?:the\s+)?(?:blue|navy)\b/i.test(lower)) {
      return 'forest_emerald';
    }
    if (/\b(?:no|not|don'?t\s+(?:want|like|use)|hate|remove)\s+(?:the\s+)?(?:orange)\b/i.test(lower)) {
      return 'navy_gold';
    }
  }
  return null;
}

export function buildInstantBlueprint(params: {
  spec: ExtractedSpec;
  projectType: ProjectType;
  history?: Array<{ role: string; content: string }>;
  visitorCountry?: string;
}): PreviewBlueprint {
  const { spec, projectType, history = [], visitorCountry = 'NG' } = params;
  const signals = extractClientSignals(history, '', spec, projectType);
  const market = resolveTargetMarket(visitorCountry, history);
  const seed = getDomainBlueprintSeed(signals.domain, signals.subVariant);

  const brand = (
    (spec.businessName && isLikelyBrandNameCandidate(spec.businessName) ? toCleanTitleCase(spec.businessName) : '') ||
    signals.brandName ||
    deriveWorkingName(signals.domain, signals.subVariant, signals.coreIdea, projectType)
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
    mobileScreen.rows = mobileScreen.rows.map((row) => {
      if (/\b(receipt|payment|order\s+total|paystack|transfer)\b/i.test(`${row.label} ${row.value}`)) {
        return {
          ...row,
          label: /whatsapp/i.test(row.label) ? 'WhatsApp Alert' : 'Request Status',
          value: /whatsapp/i.test(row.label) ? 'Sent to User' : 'Confirmed Live',
        };
      }
      return row;
    });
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
          subtitle: pillars[i].subtitle.replace(/Paystack(?:\s*,?\s*Transfer)?\s*,?\s*/gi, 'Bank Transfer · '),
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
  const preferredPalette = detectPreferredPalette(history, seed.palette);

  // Localize currency symbols & payment gateways cleanly when target market is non-NG (UK, US, CA, GH, KE, ZA, INTL)
  const localizedSubFilters = seed.subFilters.map((f) =>
    market.code === 'NG' ? f : f.replace(/₦/g, market.currencySymbol)
  );
  const localizedTiles = seed.tiles.map((t) => ({
    ...t,
    priceOrMeta: t.priceOrMeta ? localizeCurrencyText(t.priceOrMeta, market) : t.priceOrMeta,
  }));
  mobileScreen.rows = mobileScreen.rows.map((r) => ({
    ...r,
    value: r.value ? localizeCurrencyText(r.value, market) : r.value,
  }));

  if (market.code !== 'NG' && signals.paymentPref !== 'no_payment' && signals.paymentPref !== 'pins_only') {
    for (let i = 0; i < pillars.length; i += 1) {
      if (/paystack/i.test(`${pillars[i].title} ${pillars[i].subtitle}`)) {
        pillars[i] = {
          ...pillars[i],
          subtitle: pillars[i].subtitle.replace(/Paystack/gi, market.onlinePayItems[0]),
        };
      }
    }
    if (signals.paymentPref !== 'bank_transfer') {
      systemCards[targetPayIdx] = {
        ...systemCards[targetPayIdx],
        title: market.onlinePayTitle,
        description:
          market.code === 'INTL'
            ? 'Accept international cards (USD/GBP/EUR) alongside local payments automatically.'
            : `Accept instant ${market.onlinePayItems[0]} and ${market.onlinePayItems[1]} payments in ${market.currencyCode}.`,
        kind: 'dual_tiles',
        items: [...market.onlinePayItems],
      };
    }
  }

  const architecture: BlueprintArchitecture = {
    archetype,
    palette: preferredPalette || seed.palette,
    brandSubtitle: seed.brandSubtitle,
    blueprintTag: `${brandUpper} · SYSTEM BLUEPRINT`,
    domainOrWindowTitle:
      archetype === 'mobile_app_suite'
        ? /\bapp$/i.test(brand)
          ? brand
          : `${brand} App`
        : domainHost,
    pillars,
    sidebarItems,
    topActionLabel,
    heroHeadline,
    heroTags,
    modeLabel: seed.modeLabel,
    modeTabs: [...seed.modeTabs],
    subFilters: localizedSubFilters,
    tiles: localizedTiles,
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
