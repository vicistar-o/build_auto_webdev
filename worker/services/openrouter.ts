import type {
  BlueprintArchetype,
  BlueprintArchitecture,
  BlueprintIconKey,
  BlueprintPaletteId,
  BlueprintPillar,
  BlueprintSystemCard,
  BlueprintTile,
  ExtractedSpec,
  PlatformConfigRow,
  PreviewBlueprint,
  PreviewBlueprintItem,
  PreviewBlueprintView,
  ProjectType,
  ScopingMessageRow,
} from '../types';

export interface ScopingTurnResult {
  reply: string;
  replies: string[];
  suggestedReplies: string[];
  readinessPercent: number;
  isReadyForPreview: boolean;
  extractedSpec: ExtractedSpec;
  usedFallback: boolean;
}

interface OpenRouterCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message?: string;
  };
}

function safeJsonParseObject<T>(rawText: string): T | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch?.[1]) {
      try {
        return JSON.parse(fenceMatch[1].trim()) as T;
      } catch {
        // continue
      }
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function extractHtmlDocument(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  const fenceMatch = trimmed.match(/```(?:html)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch?.[1]?.trim() || trimmed;
  if (/<html[\s>]/i.test(candidate) || /<!doctype html>/i.test(candidate)) {
    const startIdx = candidate.search(/<!doctype html>|<html[\s>]/i);
    return startIdx >= 0 ? candidate.slice(startIdx) : candidate;
  }
  return null;
}

async function callOpenRouterChat(
  apiKey: string,
  model: string,
  reasoningEffort: string,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  maxTokens: number,
  useJsonFormat: boolean
): Promise<string> {
  const body: Record<string, unknown> = {
    model,
    messages,
    max_tokens: maxTokens,
    temperature: 0.55,
  };

  if (reasoningEffort && ['low', 'medium', 'high'].includes(reasoningEffort)) {
    body.reasoning = { effort: reasoningEffort };
  }
  if (useJsonFormat) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': 'https://build.aliax.xyz',
      'X-Title': 'Aliax Services Engineering Desk',
    },
    body: JSON.stringify(body),
  });

  const data = (await res.json().catch(() => ({}))) as OpenRouterCompletionResponse;
  if (!res.ok) {
    throw new Error(data.error?.message || `OpenRouter error ${res.status}`);
  }
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('OpenRouter returned empty content');
  }
  return content;
}

function mergeSpec(prev: ExtractedSpec, next: Partial<ExtractedSpec>, projectType: ProjectType): ExtractedSpec {
  const businessName = (next.businessName || prev.businessName || '').trim();
  const projectTitle = (next.projectTitle || prev.projectTitle || businessName || '').trim();
  const keyModules = Array.isArray(next.keyModules) && next.keyModules.length > 0
    ? next.keyModules.filter((m) => typeof m === 'string' && m.trim()).slice(0, 8)
    : prev.keyModules;
  const nigerianOperationalNotes =
    Array.isArray(next.nigerianOperationalNotes) && next.nigerianOperationalNotes.length > 0
      ? next.nigerianOperationalNotes.filter((m) => typeof m === 'string' && m.trim()).slice(0, 5)
      : prev.nigerianOperationalNotes;

  return {
    businessName,
    projectTitle: projectTitle || (projectType === 'website' ? 'Custom Website' : 'Custom Mobile App'),
    industry: (next.industry || prev.industry || 'Custom Software').trim(),
    coreSummary: (next.coreSummary || prev.coreSummary || '').trim(),
    targetUsers: (next.targetUsers || prev.targetUsers || 'Users & Admin').trim(),
    platforms:
      (next.platforms ||
        prev.platforms ||
        (projectType === 'mobile_app'
          ? 'Android / Mobile & Desktop Companion'
          : projectType === 'website'
          ? 'Mobile-First Web Platform'
          : 'Web Portal + Mobile App')).trim(),
    keyModules,
    scopeAssuranceBadge: (
      next.scopeAssuranceBadge ||
      prev.scopeAssuranceBadge ||
      'Full Custom Modules & Admin Controls Included'
    ).trim(),
    nigerianOperationalNotes,
  };
}

const OPENING_PRESET_MESSAGES = new Set([
  'I want to build a Mobile App',
  'I want to build a Website',
  'I want Both (Website + Mobile App)',
]);

function normalizeHighStatusBubble(raw: string): string {
  return raw
    .replace(/\s*—\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildDeterministicScopingFallback(
  userMessage: string,
  userTurnNumber: number,
  projectType: ProjectType,
  prevSpec: ExtractedSpec
): ScopingTurnResult {
  const lower = userMessage.toLowerCase();
  const nextSpec: Partial<ExtractedSpec> = { ...prevSpec };

  if (lower.includes('school') || lower.includes('cbt') || lower.includes('waec') || lower.includes('utme')) {
    nextSpec.industry = 'Education & Offline CBT';
    nextSpec.keyModules = [
      'WAEC, NECO & UTME Past Questions (15+ Subjects)',
      'Offline Lab & Student Laptop Sync',
      'Bulk School Exam Uploader',
      'Paystack Online + Offline PIN Activation',
      'Permanent Student Score History',
    ];
    nextSpec.scopeAssuranceBadge = '15+ Core Subjects & Unlimited Bulk Upload Included';
    nextSpec.nigerianOperationalNotes = [
      'Runs offline inside school computer labs and syncs scores locally to the Admin PC',
      'Supports both online Paystack card/transfer and offline scratch PINs issued at school',
    ];
  } else if (lower.includes('loan') || lower.includes('lender') || lower.includes('repay')) {
    nextSpec.industry = 'Private Lending & Credit Tracking';
    nextSpec.keyModules = [
      'Borrower Application & KYC Intake',
      'Guarantor & Identity Verification',
      'Loan Approval & Disbursement Desk',
      'Automated Monthly Repayment Tracker',
      'Overdue WhatsApp Reminder Alerts',
    ];
    nextSpec.scopeAssuranceBadge = 'Full Borrower Portal, Guarantor Checks & Admin Ledger Included';
    nextSpec.nigerianOperationalNotes = [
      'Deployed as an installable mobile web app (PWA) so private lenders are not blocked by Google Play FCCPC rules',
    ];
  } else if (lower.includes('payroll') || lower.includes('salary') || lower.includes('paye') || lower.includes('pension')) {
    nextSpec.industry = 'Nigerian Payroll & Tax Compliance';
    nextSpec.keyModules = [
      'Automated PAYE, Pension & NHF Calculator',
      'Phone + Laptop Device Linking',
      'Branded PDF Payslip Generator',
      'Paystack API + Manual Bank Payment Mode',
      'Staff Loan Deduction & Subscription Licensing',
    ];
    nextSpec.scopeAssuranceBadge = 'Full Tax Engine, Payslips & Multi-Device Sync Included';
    nextSpec.nigerianOperationalNotes = [
      'Businesses connect their own Paystack/bank API or pay manually so you avoid CBN third-party fund custody issues',
    ];
  } else if (!prevSpec.keyModules.length) {
    nextSpec.keyModules = [
      'Customer / User Front Hub',
      'Automated Intake & Payment Verification',
      'Business Owner Admin Control Panel',
      'Permanent Records & WhatsApp Alerts',
    ];
  }

  // Extract explicit business name if user answered on later turn
  if (
    !prevSpec.businessName &&
    userTurnNumber >= 2 &&
    !lower.includes('sample name') &&
    !lower.includes("don't have a name") &&
    !lower.includes('dont have a name') &&
    !lower.includes('no name') &&
    userMessage.trim().length >= 2 &&
    userMessage.trim().length <= 55 &&
    !lower.startsWith('both') &&
    !lower.startsWith('customers') &&
    !lower.startsWith('staff') &&
    !lower.startsWith('online') &&
    !lower.startsWith('offline') &&
    !lower.startsWith('manual')
  ) {
    const cleaned = userMessage.replace(/^(it is|my business is|call it|name is)\s+/i, '').trim();
    if (cleaned.split(/\s+/).length <= 6) {
      nextSpec.businessName = cleaned;
      nextSpec.projectTitle = cleaned;
    }
  }

  const merged = mergeSpec(prevSpec, nextSpec, projectType);
  if (!merged.coreSummary) {
    merged.coreSummary = userMessage.slice(0, 220);
  }

  if (userTurnNumber <= 1) {
    const isCBT = merged.industry.includes('CBT') || merged.industry.includes('Education');
    const isLoan = merged.industry.includes('Lending');
    const replies = isCBT
      ? [
          'So you want an offline CBT app for WAEC, NECO, and UTME practice plus teacher exam uploads.',
          'Will students use it on school laptops, phones, or both?',
        ]
      : isLoan
      ? [
          'Loan apps get blocked on Play Store without an FCCPC license, so an installable web app works better.',
          'Will borrowers upload bank transfer receipts, or pay straight through the app?',
        ]
      : [
          'Got it. We will include the main user screens and an admin side to manage everything.',
          'Will people use this mostly on phones, laptops, or both?',
        ];

    return {
      reply: replies.join('\n\n'),
      replies,
      suggestedReplies: ['Phones only', 'Phones & laptops'],
      readinessPercent: 40,
      isReadyForPreview: false,
      extractedSpec: merged,
      usedFallback: true,
    };
  }

  if (userTurnNumber === 2) {
    const isCBT = merged.industry.includes('CBT') || merged.industry.includes('Education');
    const replies = isCBT
      ? [
          'Lab computers can work offline and sync scores back to the admin PC.',
          'How should students unlock access: online payment, scratch PINs, or both?',
        ]
      : [
          'Will people pay online inside it, send bank transfers, or is no payment needed?',
        ];

    return {
      reply: replies.join('\n\n'),
      replies,
      suggestedReplies: isCBT
        ? ['Online + scratch PINs', 'Scratch PINs only']
        : ['Pay online', 'Bank transfer', 'No payment needed'],
      readinessPercent: 72,
      isReadyForPreview: false,
      extractedSpec: merged,
      usedFallback: true,
    };
  }

  if (!merged.businessName && userTurnNumber === 3) {
    const replies = [
      'What name should we put on this project?',
    ];
    return {
      reply: replies[0],
      replies,
      suggestedReplies: ["I don't have a name yet"],
      readinessPercent: 88,
      isReadyForPreview: false,
      extractedSpec: merged,
      usedFallback: true,
    };
  }

  if (!merged.businessName) {
    merged.businessName = merged.industry.includes('CBT') ? 'Crestview Academy' : 'Aliax Project Demo';
    merged.projectTitle = `${merged.businessName}`;
  }

  const finalReplies = [
    `${merged.businessName} is ready to preview.`,
    'Tap View Live Preview below to see how it looks.',
  ];

  return {
    reply: finalReplies.join('\n\n'),
    replies: finalReplies,
    suggestedReplies: [],
    readinessPercent: 100,
    isReadyForPreview: true,
    extractedSpec: merged,
    usedFallback: true,
  };
}

export async function runScopingTurn(params: {
  apiKey?: string;
  config: PlatformConfigRow;
  projectType: ProjectType;
  history: ScopingMessageRow[];
  userMessage: string;
  prevSpec: ExtractedSpec;
}): Promise<ScopingTurnResult> {
  const { apiKey, config, projectType, history, userMessage, prevSpec } = params;
  const substantivePriorTurns = history.filter(
    (m) => m.role === 'user' && !OPENING_PRESET_MESSAGES.has(m.content.trim())
  ).length;
  const userTurnNumber = substantivePriorTurns + 1;

  if (!apiKey || !apiKey.trim()) {
    return buildDeterministicScopingFallback(userMessage, userTurnNumber, projectType, prevSpec);
  }

  const typeLabel =
    projectType === 'mobile_app'
      ? 'Mobile App'
      : projectType === 'website'
      ? 'Website'
      : 'Website + Mobile App';

  const systemPrompt = `You are a calm, practical software engineer at Aliax Services (Awka, Nigeria; CAC BN 9763151) helping someone plan their ${typeLabel} on a short mobile brief.

LANGUAGE & TONE RULES (STRICT):
1. Use straight, simple everyday English that anyone understands at a glance. No big grammar, no corporate jargon, no long sentences.
2. NEVER assume they already own a business. They might be building a personal idea, a new startup, a community/church/school project, or a business. Say "your project", "your app", "your site", or "people using it" instead of forcing "your business".
3. FORBIDDEN WORDS & PUNCTUATION: Never use "Great idea", "Awesome", "Amazing", "Wonderful", "Perfect", "Understood", "To confirm we align", "Everything makes sense", "Feel free", "I'm flexible", "streamline", "facilitate", "leverage", "workflow", "operational", "sir", "boss", bullet points, or em-dashes ("—").
4. SHORT CLEAR LINES: Return 1 or 2 short items inside "replies". Each item MUST be 8 to 20 words max, easy to read in 2 seconds.
   - When returning 2 items: item 1 is a short plain note showing you got what they said (shown in a "Noted" box); item 2 is ONE direct, simple question (shown as the main heading).
   - When returning 1 item: it is ONE direct, simple question.
5. NEVER ask about budget or quote build prices. Focus only on what the app/website should do so we can build an accurate preview.
6. PRACTICAL NIGERIAN TIP (max 1 short plain sentence ONLY if directly relevant):
   - Offline school CBT: lab PCs can work offline and sync scores to the admin PC; supports online pay or scratch PINs.
   - Loan apps: Play Store blocks loan apps without an FCCPC license, so an installable mobile web app works better.
   - Payments/marketplaces: users can connect their own Paystack/bank account or confirm transfers manually.
7. QUICK OPTIONS ("suggestedReplies"):
   - Return [] when you want them to type their own details.
   - Return 2 to 3 very short options ONLY for simple choice questions (e.g. ["Phones only", "Phones & laptops"] or ["Pay online", "Bank transfer", "No payment needed"] or ["I don't have a name yet"] on Turn 3).
8. TURN PLAN (Current substantive turn = ${userTurnNumber}, Type = ${typeLabel}):
   - Turn 1: Item 1 briefly sums up what they want in 1 plain sentence. Item 2 asks 1 simple question about who uses it or what devices (phones, laptops, or both). readinessPercent=40, isReadyForPreview=false.
   - Turn 2: Give at most 1 short practical tip in Item 1 if relevant, then ask 1 simple question about payments or the main action users take (include "No payment needed" if relevant). readinessPercent=72, isReadyForPreview=false.
   - Turn 3: If extractedSpec.businessName is still empty, ask in 1 short item: "What name should we put on this project?" with suggestedReplies=["I don't have a name yet"], readinessPercent=88, isReadyForPreview=false. If the name is already clear, confirm it is ready in 2 short items and set readinessPercent=100, isReadyForPreview=true, suggestedReplies=[].
   - Turn 4+: Force isReadyForPreview=true, readinessPercent=100, suggestedReplies=[]. If businessName is blank or the user said they don't have a name yet, invent a clean, realistic, memorable name that fits their exact idea. Tell them plainly to tap View Live Preview below.

Previously extracted spec: ${JSON.stringify(prevSpec)}

Return ONLY valid JSON:
{
  "replies": ["short plain line 1", "optional short plain question 2"],
  "suggestedReplies": [],
  "readinessPercent": 40,
  "isReadyForPreview": false,
  "extractedSpec": {
    "businessName": "string",
    "projectTitle": "string",
    "industry": "string",
    "coreSummary": "string (1-2 simple sentences)",
    "targetUsers": "string",
    "platforms": "string",
    "keyModules": ["3 to 6 short plain module names"],
    "scopeAssuranceBadge": "string",
    "nigerianOperationalNotes": ["short practical notes"]
  }
}`;

  const chatMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    })),
    { role: 'user', content: userMessage },
  ];

  const model = config.scoping_model || 'google/gemini-3.8-flash';

  try {
    let rawContent = '';
    try {
      rawContent = await callOpenRouterChat(apiKey, model, 'low', chatMessages, 900, true);
    } catch {
      rawContent = await callOpenRouterChat(apiKey, model, 'low', chatMessages, 900, false);
    }

    const parsed = safeJsonParseObject<{
      reply?: string;
      replies?: string[];
      suggestedReplies?: string[];
      readinessPercent?: number;
      isReadyForPreview?: boolean;
      extractedSpec?: Partial<ExtractedSpec>;
    }>(rawContent);

    const rawReplies = Array.isArray(parsed?.replies)
      ? parsed.replies.filter((s): s is string => typeof s === 'string' && Boolean(s.trim())).slice(0, 2)
      : parsed?.reply
      ? [parsed.reply]
      : [];

    if (!parsed || rawReplies.length === 0) {
      throw new Error('Malformed JSON from scoping model');
    }

    const cleanedReplies = rawReplies.map(normalizeHighStatusBubble).filter(Boolean);
    const merged = mergeSpec(prevSpec, parsed.extractedSpec || {}, projectType);
    const forceReady = userTurnNumber >= 4;
    const isReady = forceReady || Boolean(parsed.isReadyForPreview);
    const readiness = isReady
      ? 100
      : Math.max(30, Math.min(95, Number(parsed.readinessPercent) || userTurnNumber * 28));

    if (isReady && !merged.businessName) {
      merged.businessName =
        merged.industry.includes('School') || merged.industry.includes('CBT')
          ? 'Crestview Academy'
          : 'Aliax Project Demo';
      merged.projectTitle = `${merged.businessName} ${projectType === 'website' ? 'Website' : 'App'}`;
    }

    const suggestions = isReady
      ? []
      : Array.isArray(parsed.suggestedReplies)
      ? parsed.suggestedReplies.filter((s) => typeof s === 'string' && s.trim()).slice(0, 3)
      : [];

    return {
      reply: cleanedReplies.join('\n\n'),
      replies: cleanedReplies,
      suggestedReplies: suggestions,
      readinessPercent: readiness,
      isReadyForPreview: isReady,
      extractedSpec: merged,
      usedFallback: false,
    };
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'runScopingTurn fell back deterministically',
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return buildDeterministicScopingFallback(userMessage, userTurnNumber, projectType, prevSpec);
  }
}

export function injectPreviewPostMessageBridge(html: string, projectTitle: string): string {
  const bridgeScript = `<script>
(function () {
  if (window.__aliaxBridgeInstalled) return;
  window.__aliaxBridgeInstalled = true;

  function emitOpenMainSystem(featureLabel) {
    try {
      window.parent.postMessage(
        {
          type: 'ALIAX_ENTER_MAIN_SYSTEM',
          feature: String(featureLabel || 'Full Working System').trim().slice(0, 80),
          projectTitle: ${JSON.stringify(projectTitle)}
        },
        '*'
      );
    } catch (e) {
      // Ignore cross-origin errors
    }
  }

  window.aliaxOpenMainSystem = emitOpenMainSystem;

  document.addEventListener('click', function (ev) {
    var target = ev.target && ev.target.closest ? ev.target.closest('[data-lock-feature], button, a, [role="button"]') : null;
    if (!target) return;
    if (target.hasAttribute('data-surface-filter') || target.classList.contains('surface-tab')) {
      return;
    }
    if (target.hasAttribute('data-lock-feature')) {
      ev.preventDefault();
      ev.stopPropagation();
      emitOpenMainSystem(target.getAttribute('data-lock-feature') || target.textContent);
      return;
    }
    var tag = target.tagName ? target.tagName.toLowerCase() : '';
    if (tag === 'a' || tag === 'button' || target.getAttribute('role') === 'button') {
      ev.preventDefault();
      ev.stopPropagation();
      emitOpenMainSystem(target.textContent || 'Main Working System');
    }
  }, true);

  document.addEventListener('submit', function (ev) {
    ev.preventDefault();
    ev.stopPropagation();
    emitOpenMainSystem('Submit & Open Working System');
  }, true);
})();
</script>`;

  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${bridgeScript}</body>`);
  }
  return `${html}\n${bridgeScript}`;
}

function clampAccentColor(value: unknown): PreviewBlueprint['accentColor'] {
  if (value === 'emerald' || value === 'blue' || value === 'amber' || value === 'teal' || value === 'rose') {
    return value;
  }
  return 'emerald';
}

const VALID_ARCHETYPES = new Set<BlueprintArchetype>([
  'workspace_portal',
  'marketplace_store',
  'service_booking',
  'mobile_app_suite',
]);

const VALID_PALETTES = new Set<BlueprintPaletteId>([
  'navy_gold',
  'orange_charcoal',
  'forest_emerald',
  'royal_amber',
  'crimson_slate',
]);

const VALID_ICONS = new Set<BlueprintIconKey>([
  'phone',
  'bag',
  'tv',
  'shoe',
  'book',
  'calc',
  'flask',
  'chart',
  'calendar',
  'wallet',
  'shield',
  'truck',
  'home',
  'heart',
  'users',
  'file',
  'cart',
  'grid',
  'check',
  'bolt',
  'building',
  'globe',
]);

function clampArchetype(value: unknown, fallback: BlueprintArchetype): BlueprintArchetype {
  if (typeof value === 'string' && VALID_ARCHETYPES.has(value as BlueprintArchetype)) {
    return value as BlueprintArchetype;
  }
  return fallback;
}

function clampPalette(value: unknown, fallback: BlueprintPaletteId): BlueprintPaletteId {
  if (typeof value === 'string' && VALID_PALETTES.has(value as BlueprintPaletteId)) {
    return value as BlueprintPaletteId;
  }
  return fallback;
}

function clampIcon(value: unknown, fallback: BlueprintIconKey = 'grid'): BlueprintIconKey {
  if (typeof value === 'string' && VALID_ICONS.has(value as BlueprintIconKey)) {
    return value as BlueprintIconKey;
  }
  return fallback;
}

function trimAtWord(input: unknown, maxLen: number, fallback = ''): string {
  const cleaned = typeof input === 'string' ? input.replace(/\s+/g, ' ').trim() : '';
  const text = cleaned || fallback;
  if (text.length <= maxLen) return text;
  const slice = text.slice(0, maxLen).trim();
  const lastSpace = slice.lastIndexOf(' ');
  if (lastSpace >= Math.floor(maxLen * 0.55)) {
    return slice.slice(0, lastSpace).replace(/[,;:\-–(]+$/, '').trim();
  }
  return slice.replace(/[,;:\-–(]+$/, '').trim();
}

function makeDomainSlug(brand: string): string {
  const cleaned = brand
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 18);
  return `${cleaned || 'aliaxproject'}.com`;
}

export function buildFallbackPreviewBlueprint(
  spec: ExtractedSpec,
  projectType: ProjectType
): PreviewBlueprint {
  const brand = (spec.businessName || spec.projectTitle || 'Custom System').trim();
  const brandUpper = brand.toUpperCase().slice(0, 22);
  const domain = makeDomainSlug(brand);
  const textContext = `${brand} ${spec.industry} ${spec.coreSummary} ${spec.keyModules.join(' ')}`.toLowerCase();

  // 1. Education / School / CBT Blueprint (Wrightsville CBT style)
  if (
    textContext.includes('school') ||
    textContext.includes('cbt') ||
    textContext.includes('waec') ||
    textContext.includes('exam') ||
    textContext.includes('student')
  ) {
    return {
      __type: 'aliax_preview_blueprint_v1',
      brandName: brand,
      tagline: 'Offline Exam & Past Questions Suite',
      accentColor: 'blue',
      surfaceTheme: 'light',
      statusBadge: 'Offline Mode Active',
      scopeGuarantee: spec.scopeAssuranceBadge || '15+ Subjects, Offline Lab Sync & Scratch PINs Included',
      heroMetric: { label: 'Question Bank Loaded', value: '12,400+', delta: 'WAEC · NECO · UTME' },
      quickStats: [
        { label: 'Mode', value: '100% Offline' },
        { label: 'Scoring', value: 'Instant Sync' },
      ],
      views: [
        {
          id: 'student',
          label: 'Student CBT',
          headline: 'Exam & Practice Rooms',
          description: 'Zero-data testing on lab computers, tablets, and phones.',
          items: [
            { title: 'WAEC & NECO Practice', subtitle: 'Timed objective + theory with instant scripts', badge: '15 Subjects', actionLabel: 'Start Test' },
            { title: 'JAMB UTME Simulator', subtitle: 'Full 4-subject mock environment with calculator', badge: 'Mock Ready', actionLabel: 'Open Exam' },
            { title: 'School Internal Exam', subtitle: 'Teacher-uploaded term test requiring seat PIN', badge: 'PIN Locked', actionLabel: 'Enter Hall' },
          ],
        },
        {
          id: 'teacher',
          label: 'Teacher Desk',
          headline: 'Exam Upload & Grading',
          description: 'Upload Word or Excel papers and inspect class scores locally.',
          items: [
            { title: 'Bulk Exam Uploader', subtitle: 'Import JSS1 to SS3 questions in one file', badge: 'Excel / Word', actionLabel: 'Upload' },
            { title: 'Admin PC Score Sync', subtitle: 'Pull offline lab submissions into master sheet', badge: 'Auto Merge', actionLabel: 'Sync Scores' },
            { title: 'Term Performance Log', subtitle: 'Printable student result sheets and rank list', badge: 'Export PDF', actionLabel: 'View Sheet' },
          ],
        },
        {
          id: 'access',
          label: 'PIN & Access',
          headline: 'Activation & Licensing',
          description: 'Issue offline scratch codes or collect online fees automatically.',
          items: [
            { title: 'Generate Scratch PINs', subtitle: 'Create batch access codes for students without data', badge: 'Batch Issue', actionLabel: 'Issue PINs' },
            { title: 'Paystack Online Unlock', subtitle: 'Automatic transfer and card verification for home use', badge: 'Instant Key', actionLabel: 'Configure' },
            { title: 'Device Bind Control', subtitle: 'Lock licenses to approved school lab machines', badge: 'Protected', actionLabel: 'Manage' },
          ],
        },
      ],
      primaryActionLabel: 'Proceed to Development',
      architecture: {
        archetype: 'workspace_portal',
        palette: 'navy_gold',
        brandSubtitle: 'OFFLINE EXAM & PAST QUESTIONS SUITE',
        blueprintTag: `${brandUpper} · CBT SYSTEM BLUEPRINT`,
        domainOrWindowTitle: `${brand} Offline CBT Suite — v1.0`,
        pillars: [
          { title: '100% Offline Ready', subtitle: 'School Lab & Student Laptops', tone: 'primary' },
          { title: 'WAEC, NECO & UTME', subtitle: 'Random, Yearly & Topic-Wise', tone: 'accent' },
          { title: 'Dual Access', subtitle: 'Paystack Online & Offline PINs', tone: 'green' },
        ],
        sidebarItems: [
          'Exam Hub',
          'WAEC Past Questions',
          'NECO Past Questions',
          'UTME / JAMB Prep',
          'School Internal CBT',
          'Student Results',
        ],
        topActionLabel: 'Activate / Enter PIN',
        heroHeadline: 'Offline CBT & Past Questions — Write Exams Without Internet',
        heroTags: ['Pre-Loaded WAEC/NECO/UTME', 'School Exams', 'Instant Scoring'],
        modeLabel: 'Select Exam & Practice Mode',
        modeTabs: ['WAEC', 'NECO', 'UTME / JAMB', 'School Internal CBT'],
        subFilters: ['Random Mode', 'Yearly Mode', 'Topic-Wise Mode'],
        tiles: [
          { title: 'Mathematics', subtitle: '40 Timed Questions', priceOrMeta: '1990–2025', icon: 'calc', actionLabel: 'Select' },
          { title: 'English Language', subtitle: 'Comprehension & Lexis', priceOrMeta: '60 Mins', icon: 'book', actionLabel: 'Select' },
          { title: 'Physics & Chem', subtitle: 'Formulas & Practicals', priceOrMeta: 'Calculator', icon: 'flask', actionLabel: 'Select' },
          { title: 'Biology & Econs', subtitle: 'Instant Score Sheet', priceOrMeta: 'Auto Grade', icon: 'chart', actionLabel: 'Select' },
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
            { label: '(C) Zero net force', value: 'Option C' },
            { label: '(D) Energy decreases', value: 'Option D' },
          ],
          footerStatus: 'Saves offline & syncs score straight to Admin PC',
        },
        systemCards: [
          {
            title: 'SCHOOL BULK UPLOADER',
            description: 'Upload internal school exams in bulk (Word or Excel) for term tests.',
            kind: 'action_button',
            accent: 'primary',
            items: ['+ Bulk Upload Exam'],
          },
          {
            title: 'DUAL PAYMENT & PIN ACCESS',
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
            items: ['Instant Result Sheet', 'Class Ranking Export', 'Zero Internet Needed'],
          },
        ],
      },
    };
  }

  // 2. Marketplace / Store / E-Commerce / Classifieds / Real Estate / Food (eliMama style)
  if (
    textContext.includes('market') ||
    textContext.includes('sell') ||
    textContext.includes('shop') ||
    textContext.includes('store') ||
    textContext.includes('vendor') ||
    textContext.includes('product') ||
    textContext.includes('buy') ||
    textContext.includes('fashion') ||
    textContext.includes('food') ||
    textContext.includes('property') ||
    textContext.includes('real estate') ||
    textContext.includes('cars') ||
    textContext.includes('classified')
  ) {
    const isFood = textContext.includes('food') || textContext.includes('restaurant') || textContext.includes('meal');
    const isProperty = textContext.includes('property') || textContext.includes('real estate') || textContext.includes('house') || textContext.includes('apartment');
    return {
      __type: 'aliax_preview_blueprint_v1',
      brandName: brand,
      tagline: isFood
        ? 'Fast Food Ordering & Delivery Store'
        : isProperty
        ? 'Verified Property Listings & Inspection Desk'
        : 'Online Marketplace & Direct WhatsApp Store',
      accentColor: 'amber',
      surfaceTheme: 'light',
      statusBadge: 'Verified Listings',
      scopeGuarantee: spec.scopeAssuranceBadge || 'Storefront, Admin Approval & Direct Payments Included',
      heroMetric: { label: 'Active Listings', value: '480+ Live', delta: '100% Admin-Checked' },
      quickStats: [
        { label: 'Checkout', value: 'Paystack + Transfer' },
        { label: 'Alerts', value: 'Direct WhatsApp' },
      ],
      views: [
        {
          id: 'catalog',
          label: 'Storefront',
          headline: 'Browse & Order Fast',
          description: 'Clean category browsing built for phones and desktop.',
          items: [
            { title: 'Featured Listings Grid', subtitle: 'Filter by category, state, or price in one tap', badge: 'Live Feed', actionLabel: 'Browse' },
            { title: 'Instant WhatsApp & Pay', subtitle: 'Buyers chat directly or check out with Paystack', badge: 'Fast Close', actionLabel: 'Order' },
            { title: 'Boosted Top Slots', subtitle: 'Highlight priority offers at the top of search', badge: 'VIP Slot', actionLabel: 'Boost' },
          ],
        },
        {
          id: 'admin',
          label: 'Admin Gate',
          headline: 'Approve Every Listing',
          description: 'Review incoming posts or orders before they go live.',
          items: [
            { title: 'Pending Approvals', subtitle: 'One-tap approve or reject from your phone', badge: 'Protected', actionLabel: 'Review' },
            { title: 'Order & Vendor Ledger', subtitle: 'Track payments, deliveries, and seller accounts', badge: 'Auto Sync', actionLabel: 'Open' },
            { title: 'Ad & Pixel Tracking', subtitle: 'Built-in Facebook, Instagram & TikTok tracking', badge: 'Ad Ready', actionLabel: 'Inspect' },
          ],
        },
        {
          id: 'payments',
          label: 'Payments',
          headline: 'Flexible Nigerian Checkout',
          description: 'Collect listing fees, orders, or bank transfers smoothly.',
          items: [
            { title: 'Paystack & Transfer', subtitle: 'Automatic receipts and instant order confirmation', badge: 'NGN Ready', actionLabel: 'Pay' },
            { title: 'Vendor Subscriptions', subtitle: 'Charge per post or monthly featured store plans', badge: 'Recurring', actionLabel: 'Manage' },
            { title: 'Daily Sales Tally', subtitle: 'Clear revenue records you can export anytime', badge: 'Live Log', actionLabel: 'Export' },
          ],
        },
      ],
      primaryActionLabel: 'Proceed to Development',
      architecture: {
        archetype: 'marketplace_store',
        palette: isFood ? 'crimson_slate' : 'orange_charcoal',
        brandSubtitle: isProperty ? 'VERIFIED PROPERTY PLATFORM' : 'ONLINE STORE & MARKETPLACE SYSTEM',
        blueprintTag: `${brandUpper} · SYSTEM BLUEPRINT`,
        domainOrWindowTitle: domain,
        pillars: [
          { title: 'Clean Storefront', subtitle: 'Fast Mobile & Desktop Browsing', tone: 'primary' },
          { title: 'Admin Approval', subtitle: 'Full Owner Control Dashboard', tone: 'accent' },
          { title: 'Direct WhatsApp & Pay', subtitle: 'Paystack, Transfer & Instant Chat', tone: 'green' },
        ],
        sidebarItems: isProperty
          ? ['Apartments', 'Lands & Plots', 'Shortlets', 'Commercial', 'Estates', 'Verified Agents']
          : isFood
          ? ['Hot Meals', 'Drinks & Combos', 'Party Trays', 'Bulk Orders', 'Express Delivery', 'Order Tracker']
          : ['Phones & Gadgets', 'Fashion & Style', 'Home & Living', 'Electronics', 'Accessories', 'Featured Deals'],
        topActionLabel: isProperty ? '+ Post Property' : isFood ? 'View Cart (2)' : '+ Post Listing',
        heroHeadline: isProperty
          ? 'Find Verified Properties — Book Inspections Directly'
          : isFood
          ? 'Order Fresh Meals Online — Fast Delivery Across Town'
          : `Shop & Sell With Confidence on ${brand}`,
        heroTags: ['Featured Slots', '100% Admin-Checked', 'Direct WhatsApp'],
        modeLabel: 'Filter Listings',
        modeTabs: isProperty
          ? ['Featured Homes', 'Newly Verified', 'Rent', 'Buy']
          : ['Featured Deals', 'New Arrivals', 'Top Rated', 'Best Sellers'],
        subFilters: ['All States', 'Sort: Price ₦'],
        tiles: isProperty
          ? [
              { title: '3-Bed Terrace Duplex', subtitle: 'Lekki Phase 1, Lagos', priceOrMeta: '₦85,000,000', badge: 'VERIFIED', icon: 'home', actionLabel: 'WhatsApp' },
              { title: '2-Bed Serviced Flat', subtitle: 'Wuse II, Abuja', priceOrMeta: '₦4,500,000/yr', badge: 'FEATURED', icon: 'building', actionLabel: 'WhatsApp' },
              { title: 'Commercial Plaza Shop', subtitle: 'Awka, Anambra', priceOrMeta: '₦1,800,000/yr', badge: 'VERIFIED', icon: 'building', actionLabel: 'WhatsApp' },
              { title: 'Dry Table Land 600sqm', subtitle: 'Enugu GRA', priceOrMeta: '₦28,000,000', badge: 'C OF O', icon: 'home', actionLabel: 'WhatsApp' },
            ]
          : [
              { title: 'Phones & Gadgets', subtitle: 'Lagos, NG · Verified', priceOrMeta: '₦185,000', badge: 'FEATURED', icon: 'phone', actionLabel: 'WhatsApp' },
              { title: 'Fashion & Handbags', subtitle: 'Abuja, NG · Verified', priceOrMeta: '₦42,000', badge: 'APPROVED', icon: 'bag', actionLabel: 'WhatsApp' },
              { title: 'Smart TV & Home', subtitle: 'Port Harcourt, NG', priceOrMeta: '₦240,000', badge: 'FEATURED', icon: 'tv', actionLabel: 'WhatsApp' },
              { title: 'Sneakers & Footwear', subtitle: 'Awka, NG · Verified', priceOrMeta: '₦38,500', badge: 'APPROVED', icon: 'shoe', actionLabel: 'WhatsApp' },
            ],
        primaryCtaLabel: 'Browse All Listings',
        mobileScreen: {
          title: 'MOBILE STORE VIEW',
          statusLeft: 'Verified + Direct WhatsApp',
          statusRight: 'Live',
          headline: `${brand} Mobile`,
          rows: [
            { label: isProperty ? '3-Bed Terrace Duplex' : 'Phones & Gadgets', value: isProperty ? '₦85M' : '₦185,000', active: true },
            { label: isProperty ? '2-Bed Serviced Flat' : 'Fashion & Handbags', value: isProperty ? '₦4.5M' : '₦42,000' },
            { label: isProperty ? 'Commercial Shop' : 'Smart TV & Home', value: isProperty ? '₦1.8M' : '₦240,000' },
          ],
          footerStatus: 'Works smoothly on Android, iPhone & desktop browsers',
        },
        systemCards: [
          {
            title: 'PAYMENTS & LISTING FEES',
            description: 'Collect online payments, transfers, or boosted listing fees cleanly.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'ADMIN APPROVAL GATE',
            description: 'You approve or reject every incoming post or order before it goes live.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Reject'],
          },
          {
            title: 'AD PIXEL & WHATSAPP ROUTER',
            description: 'Ready for Facebook & Instagram ads with direct WhatsApp lead routing.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Instagram & Facebook Pixel', 'TikTok Pixel Ready', 'Direct WhatsApp Router'],
          },
        ],
      },
    };
  }

  // 3. Loan / Fintech / Savings OR Pure Mobile App Projects (mobile_app_suite)
  if (
    projectType === 'mobile_app' ||
    textContext.includes('loan') ||
    textContext.includes('lender') ||
    textContext.includes('credit') ||
    textContext.includes('wallet') ||
    textContext.includes('delivery') ||
    textContext.includes('ride') ||
    textContext.includes('logistics')
  ) {
    const isLoan =
      textContext.includes('loan') || textContext.includes('lender') || textContext.includes('credit') || textContext.includes('repay');
    const isLogistics =
      textContext.includes('delivery') || textContext.includes('ride') || textContext.includes('logistics') || textContext.includes('dispatch');

    const modules =
      spec.keyModules.length >= 3
        ? spec.keyModules
        : isLoan
        ? ['Fast Loan Request', 'Guarantor & ID Check', 'Auto Repayment Ledger']
        : isLogistics
        ? ['Request Pickup', 'Live Rider Tracking', 'Instant Delivery Receipt']
        : ['Fast Mobile Sign-In', 'Main User Action Hub', 'Live Status & Alerts'];

    return {
      __type: 'aliax_preview_blueprint_v1',
      brandName: brand,
      tagline: isLoan
        ? 'Mobile Loan & Repayment System'
        : isLogistics
        ? 'Mobile Dispatch & Delivery Tracking App'
        : 'Custom Android & iOS Mobile App',
      accentColor: isLoan ? 'blue' : 'emerald',
      surfaceTheme: 'light',
      statusBadge: isLoan ? 'Installable Mobile App' : 'Android & iOS Ready',
      scopeGuarantee: spec.scopeAssuranceBadge || 'Full Mobile App Screens, Admin Control & Alerts Included',
      heroMetric: {
        label: isLoan ? 'Active Loan Book' : isLogistics ? 'Daily Deliveries' : 'Active Mobile Users',
        value: isLoan ? '₦4,850,000' : isLogistics ? '142 Today' : '1,240+',
        delta: 'Live Cloud Sync',
      },
      quickStats: [
        { label: 'Devices', value: 'Android & iOS' },
        { label: 'Admin', value: 'Live Control' },
      ],
      views: [
        {
          id: 'mobile',
          label: 'Mobile App',
          headline: `${brand} User App`,
          description: spec.coreSummary || 'Fast mobile screens built for smooth daily phone use.',
          items: [
            { title: modules[0], subtitle: 'Simple tap-through flow built for mobile users', badge: 'Core Screen', actionLabel: 'Open' },
            { title: modules[1], subtitle: 'Real-time updates with zero page reloads', badge: 'Live Sync', actionLabel: 'Try' },
            { title: modules[2], subtitle: 'Automatic receipts and instant push/WhatsApp alerts', badge: 'Auto Alert', actionLabel: 'View' },
          ],
        },
        {
          id: 'admin',
          label: 'Admin Panel',
          headline: 'Owner Control Desk',
          description: 'Approve requests, manage users, and track every record.',
          items: [
            { title: 'Approve Requests', subtitle: 'Inspect incoming items and approve in one tap', badge: 'Owner Only', actionLabel: 'Review' },
            { title: 'User & Staff Roles', subtitle: 'Control what staff can view or edit safely', badge: 'Protected', actionLabel: 'Manage' },
            { title: 'Full Activity Log', subtitle: 'Search and export permanent history anytime', badge: 'Cloud Safe', actionLabel: 'Export' },
          ],
        },
        {
          id: 'payments',
          label: 'Payments',
          headline: 'Payments & Alerts',
          description: 'Support online payments, bank transfers, and instant notifications.',
          items: [
            { title: 'Paystack & Transfer', subtitle: 'Verify transfers or accept card payments cleanly', badge: 'NGN Ready', actionLabel: 'Verify' },
            { title: 'WhatsApp & Push Alerts', subtitle: 'Keep users updated automatically on every step', badge: 'Instant', actionLabel: 'Alerts' },
            { title: 'Daily Summary Sheet', subtitle: 'See daily totals and pending items clearly', badge: 'Live Tally', actionLabel: 'Open' },
          ],
        },
      ],
      primaryActionLabel: 'Proceed to Development',
      architecture: {
        archetype: 'mobile_app_suite',
        palette: isLoan || isLogistics ? 'royal_amber' : 'forest_emerald',
        brandSubtitle: isLoan
          ? 'MOBILE LOAN & REPAYMENT SYSTEM'
          : isLogistics
          ? 'DISPATCH & LIVE TRACKING APP'
          : 'CUSTOM ANDROID & IOS MOBILE APP',
        blueprintTag: `${brandUpper} · MOBILE APP BLUEPRINT`,
        domainOrWindowTitle: `${brand} Mobile App`,
        pillars: [
          { title: 'Android & iOS Ready', subtitle: 'Smooth Native-Feel Mobile UI', tone: 'primary' },
          { title: 'Owner Admin Panel', subtitle: 'Manage Users & Approvals Live', tone: 'accent' },
          { title: 'Instant Alerts & Pay', subtitle: 'WhatsApp, Push & NGN Payments', tone: 'green' },
        ],
        sidebarItems: ['Home', 'Activity', 'Requests', 'Payments', 'Profile'],
        topActionLabel: isLoan ? 'Apply Now' : isLogistics ? 'Send Package' : 'New Request',
        heroHeadline: isLoan
          ? 'Apply, Verify & Track Repayments From Any Phone'
          : isLogistics
          ? 'Book Dispatch Riders & Track Every Delivery Live'
          : `Fast, Simple Mobile Experience for ${brand}`,
        heroTags: isLoan
          ? ['3-Min KYC', 'Guarantor Check', 'Auto Schedule']
          : isLogistics
          ? ['Live Map', 'Rider Alerts', 'Instant Receipt']
          : ['Fast Mobile UI', 'Live Tracking', 'Instant Alerts'],
        modeLabel: 'Main App Actions',
        modeTabs: isLoan
          ? ['Apply', 'Repay', 'History']
          : isLogistics
          ? ['Send Item', 'Track', 'History']
          : ['Overview', 'Requests', 'Records'],
        subFilters: ['Active', 'Completed'],
        tiles: isLoan
          ? [
              { title: 'New Loan Request', subtitle: 'ID & bank statement', priceOrMeta: '3 mins', icon: 'wallet', actionLabel: 'Start' },
              { title: 'Guarantor Check', subtitle: 'Phone OTP confirm', priceOrMeta: 'Verified', icon: 'shield', actionLabel: 'Verify' },
              { title: 'Repayment Plan', subtitle: 'Auto due reminders', priceOrMeta: '₦45,000/mo', icon: 'calendar', actionLabel: 'View' },
              { title: 'Payment Receipt', subtitle: 'Paystack or transfer', priceOrMeta: 'Instant', icon: 'check', actionLabel: 'Pay' },
            ]
          : isLogistics
          ? [
              { title: 'Book Pickup', subtitle: 'Same-day dispatch', priceOrMeta: 'From ₦2,500', icon: 'truck', actionLabel: 'Book' },
              { title: 'Track Rider', subtitle: 'Live delivery status', priceOrMeta: 'In Transit', icon: 'bolt', actionLabel: 'Track' },
              { title: 'Bulk Business Runs', subtitle: 'Multi-stop route', priceOrMeta: 'Priority', icon: 'users', actionLabel: 'Schedule' },
              { title: 'Delivery Proof', subtitle: 'Signed photo alert', priceOrMeta: 'Verified', icon: 'check', actionLabel: 'Inspect' },
            ]
          : [
              { title: modules[0], subtitle: 'Primary mobile flow', priceOrMeta: '1-Tap', icon: 'phone', actionLabel: 'Open' },
              { title: modules[1], subtitle: 'Real-time updates', priceOrMeta: 'Live Sync', icon: 'bolt', actionLabel: 'Open' },
              { title: modules[2], subtitle: 'Saved cloud records', priceOrMeta: 'Protected', icon: 'shield', actionLabel: 'View' },
              { title: 'Notifications Hub', subtitle: 'WhatsApp & push', priceOrMeta: 'Instant', icon: 'users', actionLabel: 'Check' },
            ],
        primaryCtaLabel: isLoan ? 'Submit Loan Request' : isLogistics ? 'Book Dispatch Rider' : `Open ${brand} Flow`,
        mobileScreen: {
          title: isLoan ? 'LIVE REPAYMENT SCREEN' : isLogistics ? 'LIVE DELIVERY TRACKER' : 'LIVE ACTIVITY SCREEN',
          statusLeft: isLoan ? 'Active Loan' : isLogistics ? 'Order #ALX-408' : 'Live Status',
          statusRight: 'Synced',
          headline: isLoan ? 'Next Payment Due' : isLogistics ? 'Rider On The Way' : 'Live Request Status',
          rows: isLoan
            ? [
                { label: 'Approved Amount', value: '₦250,000' },
                { label: 'Next Installment', value: '₦45,000', active: true },
                { label: 'Guarantor Status', value: 'Verified' },
                { label: 'Auto WhatsApp Reminder', value: 'Active' },
              ]
            : isLogistics
            ? [
                { label: 'Pickup Confirmed', value: '10:15 AM' },
                { label: 'Rider En Route', value: '12 mins away', active: true },
                { label: 'Receiver Alerted', value: 'WhatsApp Sent' },
                { label: 'Payment Status', value: 'Paid (Paystack)' },
              ]
            : [
                { label: 'Request Submitted', value: 'Completed' },
                { label: 'In Progress', value: 'Active Now', active: true },
                { label: 'WhatsApp Confirmation', value: 'Sent' },
                { label: 'Admin Record Saved', value: 'Cloud Synced' },
              ],
          footerStatus: 'Real-time sync between mobile app & your Admin Dashboard',
        },
        systemCards: [
          {
            title: 'ADMIN CONTROL GATE',
            description: 'Approve requests, manage users, and view every record from one dashboard.',
            kind: 'approve_reject',
            accent: 'green',
            items: ['Approve', 'Reject'],
          },
          {
            title: 'PAYMENTS & RECEIPTS',
            description: 'Accept online Paystack checkout or verify bank transfers with instant logs.',
            kind: 'dual_tiles',
            accent: 'primary',
            items: ['Paystack Online', 'Bank Transfer'],
          },
          {
            title: 'AUTOMATED ALERTS & SYNC',
            description: 'Automatic WhatsApp, email, and push updates keep everyone informed.',
            kind: 'checklist',
            accent: 'accent',
            items: ['Instant WhatsApp Alerts', 'Cloud Backup Ledger', 'Staff Role Controls'],
          },
        ],
      },
    };
  }

  // 4. Default: Service / Consultation / Clinic / Agency / Corporate Booking Website
  const modules =
    spec.keyModules.length >= 3
      ? spec.keyModules
      : ['Online Service Booking', 'Upfront Payment & Receipts', 'Admin Appointment Manager'];

  return {
    __type: 'aliax_preview_blueprint_v1',
    brandName: brand,
    tagline: 'Custom Website & Online Booking System',
    accentColor: 'emerald',
    surfaceTheme: 'light',
    statusBadge: 'Mobile & Web Ready',
    scopeGuarantee: spec.scopeAssuranceBadge || 'Full Customer Site, Booking & Admin Controls Included',
    heroMetric: { label: 'Monthly Bookings', value: '148 Active', delta: 'Real-Time Sync' },
    quickStats: [
      { label: 'Access', value: 'Phones & Laptops' },
      { label: 'Admin', value: 'Full Control' },
    ],
    views: [
      {
        id: 'front',
        label: 'Client Site',
        headline: `${brand} Website`,
        description: spec.coreSummary || 'Clean customer website built for phones and desktop.',
        items: [
          { title: modules[0], subtitle: `Main booking & request flow for ${spec.targetUsers}`, badge: 'Live Flow', actionLabel: 'Open' },
          { title: modules[1], subtitle: 'Automatic confirmation and instant payment receipt', badge: 'Fast Pay', actionLabel: 'Book' },
          { title: modules[2], subtitle: 'Manage bookings and client records from your phone', badge: 'Admin Sync', actionLabel: 'Manage' },
        ],
      },
      {
        id: 'admin',
        label: 'Admin Desk',
        headline: 'Owner Control Panel',
        description: 'Review bookings, confirm payments, and manage your calendar.',
        items: [
          { title: 'Incoming Bookings', subtitle: 'Approve, reschedule, or message clients in one tap', badge: 'Real-Time', actionLabel: 'Review' },
          { title: 'Client History Ledger', subtitle: 'Permanent searchable client and payment records', badge: 'Cloud Safe', actionLabel: 'View' },
          { title: 'Service & Price Editor', subtitle: 'Update your services, fees, and slots anytime', badge: 'Easy Edit', actionLabel: 'Edit' },
        ],
      },
      {
        id: 'payments',
        label: 'Payments',
        headline: 'Checkout & Alerts',
        description: 'Accept online Paystack payment or bank transfer verification.',
        items: [
          { title: 'Paystack & Transfer', subtitle: 'Collect upfront booking fees with instant receipt', badge: 'NGN Ready', actionLabel: 'Pay' },
          { title: 'WhatsApp Confirmations', subtitle: 'Send automatic reminders before appointments', badge: 'Auto Alert', actionLabel: 'Setup' },
          { title: 'Daily Income Summary', subtitle: 'See paid bookings and balances at a glance', badge: 'Live Tally', actionLabel: 'Report' },
        ],
      },
    ],
    primaryActionLabel: 'Proceed to Development',
    architecture: {
      archetype: 'service_booking',
      palette: 'forest_emerald',
      brandSubtitle: 'CUSTOM WEBSITE & CLIENT BOOKING SYSTEM',
      blueprintTag: `${brandUpper} · SYSTEM BLUEPRINT`,
      domainOrWindowTitle: domain,
      pillars: [
        { title: 'Fast Mobile Website', subtitle: 'Built for Phones & Laptops', tone: 'primary' },
        { title: 'Online Booking & Pay', subtitle: 'Paystack, Transfer & Receipts', tone: 'accent' },
        { title: 'Admin Dashboard', subtitle: 'Manage Slots & Clients Live', tone: 'green' },
      ],
      sidebarItems: ['Home', 'Services', 'Book Slot', 'Pricing', 'About', 'Admin'],
      topActionLabel: 'Book Now',
      heroHeadline: `${brand} — Book Online & Pay In Under 60 Seconds`,
      heroTags: ['Mobile Friendly', 'Instant Confirmation', 'Secure Payment'],
      modeLabel: 'Services & Booking Options',
      modeTabs: ['All Services', 'Online Session', 'In-Person', 'Packages'],
      subFilters: ['Available Today', 'Instant Confirm'],
      tiles: [
        { title: modules[0], subtitle: 'Fast guided client intake', priceOrMeta: '₦25,000', badge: 'POPULAR', icon: 'calendar', actionLabel: 'Book' },
        { title: modules[1], subtitle: 'Full tailored package', priceOrMeta: '₦60,000', badge: 'RECOMMENDED', icon: 'file', actionLabel: 'Book' },
        { title: modules[2], subtitle: 'Priority direct session', priceOrMeta: '₦40,000', badge: 'AVAILABLE', icon: 'users', actionLabel: 'Book' },
        { title: 'Custom Request', subtitle: 'Send details for a quote', priceOrMeta: 'Flexible', badge: 'DIRECT', icon: 'globe', actionLabel: 'Request' },
      ],
      primaryCtaLabel: 'Confirm Booking & Pay',
      mobileScreen: {
        title: 'MOBILE BOOKING SCREEN',
        statusLeft: 'Pick Date & Time',
        statusRight: 'Open Slots',
        headline: 'Thursday, 11:00 AM',
        rows: [
          { label: 'Selected Service', value: modules[0].slice(0, 22), active: true },
          { label: 'Date & Time Slot', value: 'Thu · 11:00 AM' },
          { label: 'Payment Method', value: 'Paystack / Transfer' },
          { label: 'Confirmation', value: 'Instant WhatsApp' },
        ],
        footerStatus: 'Bookings sync instantly to your Admin Calendar & WhatsApp',
      },
      systemCards: [
        {
          title: 'BOOKING APPROVAL & CALENDAR',
          description: 'Review incoming bookings, confirm slots, or reschedule from your phone.',
          kind: 'approve_reject',
          accent: 'green',
          items: ['Confirm Slot', 'Reschedule'],
        },
        {
          title: 'UPFRONT ONLINE PAYMENT',
          description: 'Accept instant Paystack cards or bank transfers with automatic receipts.',
          kind: 'dual_tiles',
          accent: 'primary',
          items: ['Paystack Online', 'Bank Transfer'],
        },
        {
          title: 'CLIENT & RECORD MANAGER',
          description: 'Every client detail, receipt, and booking alert stays saved automatically.',
          kind: 'checklist',
          accent: 'accent',
          items: ['Auto WhatsApp Reminders', 'Client History Ledger', 'Edit Services Anytime'],
        },
      ],
    },
  };
}

function normalizeBlueprintArchitecture(
  candidate: Partial<BlueprintArchitecture> | undefined | null,
  fallback: BlueprintArchitecture
): BlueprintArchitecture {
  if (!candidate || typeof candidate !== 'object') return fallback;

  const pillars: BlueprintPillar[] =
    Array.isArray(candidate.pillars) && candidate.pillars.length >= 2
      ? candidate.pillars.slice(0, 3).map((p, idx) => ({
          title: trimAtWord(p?.title, 30, fallback.pillars[idx]?.title || 'Key Feature'),
          subtitle: trimAtWord(p?.subtitle, 40, fallback.pillars[idx]?.subtitle || 'Custom Built'),
          tone:
            p?.tone === 'primary' || p?.tone === 'accent' || p?.tone === 'green'
              ? p.tone
              : idx === 0
              ? 'primary'
              : idx === 1
              ? 'accent'
              : 'green',
        }))
      : fallback.pillars;

  const sidebarItems =
    Array.isArray(candidate.sidebarItems) && candidate.sidebarItems.length >= 3
      ? candidate.sidebarItems
          .filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
          .slice(0, 6)
          .map((s) => trimAtWord(s, 26))
      : fallback.sidebarItems;

  const heroTags =
    Array.isArray(candidate.heroTags) && candidate.heroTags.length >= 2
      ? candidate.heroTags
          .filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
          .slice(0, 3)
          .map((s) => trimAtWord(s, 30))
      : fallback.heroTags;

  const modeTabs =
    Array.isArray(candidate.modeTabs) && candidate.modeTabs.length >= 2
      ? candidate.modeTabs
          .filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
          .slice(0, 4)
          .map((s) => trimAtWord(s, 24))
      : fallback.modeTabs;

  const subFilters =
    Array.isArray(candidate.subFilters) && candidate.subFilters.length > 0
      ? candidate.subFilters
          .filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
          .slice(0, 3)
          .map((s) => trimAtWord(s, 24))
      : fallback.subFilters;

  const tiles: BlueprintTile[] =
    Array.isArray(candidate.tiles) && candidate.tiles.length >= 2
      ? candidate.tiles.slice(0, 4).map((t, idx) => {
          const fb = fallback.tiles[idx % fallback.tiles.length];
          return {
            title: trimAtWord(t?.title, 32, fb.title),
            subtitle: t?.subtitle ? trimAtWord(t.subtitle, 48) : fb.subtitle,
            priceOrMeta: t?.priceOrMeta ? trimAtWord(t.priceOrMeta, 24) : fb.priceOrMeta,
            badge: t?.badge ? trimAtWord(t.badge, 18) : fb.badge,
            icon: clampIcon(t?.icon, fb.icon),
            actionLabel: t?.actionLabel ? trimAtWord(t.actionLabel, 18) : fb.actionLabel,
          };
        })
      : fallback.tiles;

  const ms = candidate.mobileScreen;
  const mobileScreen =
    ms && typeof ms === 'object' && Array.isArray(ms.rows) && ms.rows.length >= 2
      ? {
          title: trimAtWord(ms.title, 30, fallback.mobileScreen.title),
          statusLeft: trimAtWord(ms.statusLeft, 30, fallback.mobileScreen.statusLeft),
          statusRight: trimAtWord(ms.statusRight, 18, fallback.mobileScreen.statusRight),
          headline: trimAtWord(ms.headline, 36, fallback.mobileScreen.headline),
          rows: ms.rows.slice(0, 4).map((r, idx) => ({
            label: trimAtWord(r?.label, 42, `Step ${idx + 1}`),
            value: r?.value ? trimAtWord(r.value, 34) : undefined,
            active: Boolean(r?.active),
          })),
          footerStatus: trimAtWord(ms.footerStatus, 76, fallback.mobileScreen.footerStatus),
        }
      : fallback.mobileScreen;

  const systemCards: BlueprintSystemCard[] =
    Array.isArray(candidate.systemCards) && candidate.systemCards.length >= 2
      ? candidate.systemCards.slice(0, 3).map((c, idx) => {
          const fb = fallback.systemCards[idx % fallback.systemCards.length];
          const kind =
            c?.kind === 'action_button' ||
            c?.kind === 'dual_tiles' ||
            c?.kind === 'approve_reject' ||
            c?.kind === 'checklist'
              ? c.kind
              : fb.kind;
          const accent =
            c?.accent === 'primary' || c?.accent === 'accent' || c?.accent === 'green'
              ? c.accent
              : fb.accent;
          const items =
            Array.isArray(c?.items) && c.items.length > 0
              ? c.items
                  .filter((it): it is string => typeof it === 'string' && Boolean(it.trim()))
                  .slice(0, 4)
                  .map((it) => trimAtWord(it, 32))
              : fb.items;
          return {
            title: trimAtWord(c?.title, 36, fb.title),
            description: trimAtWord(c?.description, 105, fb.description),
            kind,
            accent,
            items: items.length > 0 ? items : fb.items,
          };
        })
      : fallback.systemCards;

  return {
    archetype: clampArchetype(candidate.archetype, fallback.archetype),
    palette: clampPalette(candidate.palette, fallback.palette),
    brandSubtitle: trimAtWord(candidate.brandSubtitle, 48, fallback.brandSubtitle),
    blueprintTag: trimAtWord(candidate.blueprintTag, 48, fallback.blueprintTag),
    domainOrWindowTitle: trimAtWord(candidate.domainOrWindowTitle, 44, fallback.domainOrWindowTitle),
    pillars,
    sidebarItems,
    topActionLabel: trimAtWord(candidate.topActionLabel, 26, fallback.topActionLabel),
    heroHeadline: trimAtWord(candidate.heroHeadline, 82, fallback.heroHeadline),
    heroTags,
    modeLabel: trimAtWord(candidate.modeLabel, 38, fallback.modeLabel),
    modeTabs,
    subFilters,
    tiles,
    primaryCtaLabel: trimAtWord(candidate.primaryCtaLabel, 36, fallback.primaryCtaLabel),
    mobileScreen,
    systemCards,
  };
}

function normalizePreviewBlueprint(
  candidate: Partial<PreviewBlueprint> | null,
  spec: ExtractedSpec,
  projectType: ProjectType
): PreviewBlueprint {
  const fallback = buildFallbackPreviewBlueprint(spec, projectType);
  if (!candidate || typeof candidate !== 'object') return fallback;

  const validViews: PreviewBlueprintView[] = Array.isArray(candidate.views)
    ? candidate.views
        .filter((v) => v && typeof v.label === 'string' && Array.isArray(v.items) && v.items.length > 0)
        .slice(0, 3)
        .map((v, idx) => ({
          id: String(v.id || `tab-${idx + 1}`).trim().slice(0, 24),
          label: String(v.label).trim().slice(0, 22),
          headline: String(v.headline || v.label).trim().slice(0, 48),
          description: String(v.description || '').trim().slice(0, 110),
          items: v.items
            .filter((it) => it && typeof it.title === 'string' && it.title.trim())
            .slice(0, 4)
            .map((it): PreviewBlueprintItem => ({
              title: String(it.title).trim().slice(0, 48),
              subtitle: String(it.subtitle || '').trim().slice(0, 88),
              badge: String(it.badge || 'Included').trim().slice(0, 20),
              actionLabel: String(it.actionLabel || 'Open').trim().slice(0, 18),
            })),
        }))
        .filter((v) => v.items.length > 0)
    : [];

  const hasValidArchitecture = Boolean(
    candidate.architecture &&
      typeof candidate.architecture === 'object' &&
      Array.isArray(candidate.architecture.tiles) &&
      candidate.architecture.tiles.length >= 2
  );

  if (validViews.length < 2 && !hasValidArchitecture) {
    return fallback;
  }

  const quickStats =
    Array.isArray(candidate.quickStats) && candidate.quickStats.length >= 2
      ? candidate.quickStats.slice(0, 2).map((s) => ({
          label: String(s?.label || 'Mode').trim().slice(0, 20),
          value: String(s?.value || 'Active').trim().slice(0, 24),
        }))
      : fallback.quickStats;

  const fallbackArch = fallback.architecture!;
  const architecture = normalizeBlueprintArchitecture(candidate.architecture, fallbackArch);

  // Derive lightweight views deterministically from architecture when AI omits legacy views
  const derivedViews: PreviewBlueprintView[] =
    validViews.length >= 2
      ? validViews
      : [
          {
            id: 'main',
            label: architecture.modeTabs[0] || 'Main View',
            headline: architecture.modeLabel,
            description: architecture.heroHeadline,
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
            headline: architecture.mobileScreen.headline,
            description: architecture.mobileScreen.footerStatus,
            items: architecture.mobileScreen.rows.slice(0, 3).map((r) => ({
              title: r.label,
              subtitle: r.value || 'Synced live',
              badge: architecture.mobileScreen.statusRight,
              actionLabel: 'View',
            })),
          },
          {
            id: 'admin',
            label: 'Admin',
            headline: 'Backend Systems',
            description: 'Admin controls and payments connected behind the scenes.',
            items: architecture.systemCards.slice(0, 3).map((c) => ({
              title: c.title,
              subtitle: c.description,
              badge: 'Connected',
              actionLabel: c.items[0] || 'Manage',
            })),
          },
        ];

  const derivedAccent: PreviewBlueprint['accentColor'] =
    candidate.accentColor
      ? clampAccentColor(candidate.accentColor)
      : architecture.palette === 'navy_gold' || architecture.palette === 'royal_amber'
      ? 'blue'
      : architecture.palette === 'orange_charcoal'
      ? 'amber'
      : architecture.palette === 'crimson_slate'
      ? 'rose'
      : 'emerald';

  return {
    __type: 'aliax_preview_blueprint_v1',
    brandName: trimAtWord(candidate.brandName, 56, fallback.brandName),
    tagline: trimAtWord(candidate.tagline, 72, fallback.tagline),
    accentColor: derivedAccent,
    surfaceTheme: 'light',
    statusBadge: trimAtWord(candidate.statusBadge, 24, fallback.statusBadge),
    scopeGuarantee: trimAtWord(candidate.scopeGuarantee, 96, fallback.scopeGuarantee),
    heroMetric: {
      label: trimAtWord(candidate.heroMetric?.label, 32, architecture.pillars[0]?.title || fallback.heroMetric.label),
      value: trimAtWord(candidate.heroMetric?.value, 24, architecture.tiles[0]?.priceOrMeta || fallback.heroMetric.value),
      delta: trimAtWord(candidate.heroMetric?.delta, 30, architecture.pillars[0]?.subtitle || fallback.heroMetric.delta),
    },
    quickStats,
    views: derivedViews,
    primaryActionLabel: 'Proceed to Development',
    architecture,
  };
}

export async function generateFrontPreview(params: {
  apiKey?: string;
  config: PlatformConfigRow;
  projectType: ProjectType;
  history: ScopingMessageRow[];
  spec: ExtractedSpec;
}): Promise<{ html: string; blueprint: PreviewBlueprint; usedFallback: boolean }> {
  const { apiKey, config, projectType, history, spec } = params;
  const projectTitle = spec.businessName || spec.projectTitle || 'Custom System';

  if (!apiKey || !apiKey.trim()) {
    const blueprint = buildFallbackPreviewBlueprint(spec, projectType);
    return { html: JSON.stringify(blueprint), blueprint, usedFallback: true };
  }

  const transcript = history
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join('\n')
    .slice(0, 2600);

  const systemPrompt = `You are a Senior Software Architect at Aliax Services generating a compact System Blueprint JSON for "${projectTitle}" (${projectType}).
Return ONLY valid JSON. Use simple everyday English (no corporate jargon, no long phrases) tailored 100% to the client's idea (authentic Nigerian details: ₦, Paystack, Bank Transfer, WhatsApp, WAEC/NECO where relevant).

ARCHETYPE:
- "marketplace_store": online stores, food ordering, classifieds, fashion, real estate, multi-vendor markets
- "workspace_portal": schools/CBT, clinics, churches, dashboards, internal portals
- "service_booking": consultations, salons, hotels/shortlets, agencies, corporate booking sites
- "mobile_app_suite": whenever projectType is "mobile_app" (or dispatch/delivery/loan/wallet mobile apps)

PALETTE: "navy_gold" | "orange_charcoal" | "forest_emerald" | "royal_amber" | "crimson_slate"
ICONS: "phone","bag","tv","shoe","book","calc","flask","chart","calendar","wallet","shield","truck","home","heart","users","file","cart","grid","check","bolt","building","globe"

JSON SCHEMA (keep every string short and complete):
{
  "brandName": "${projectTitle}",
  "tagline": "3-6 word plain subtitle",
  "statusBadge": "2-3 words e.g. Live System",
  "scopeGuarantee": "1 short assurance sentence",
  "architecture": {
    "archetype": "workspace_portal | marketplace_store | service_booking | mobile_app_suite",
    "palette": "navy_gold | orange_charcoal | forest_emerald | royal_amber | crimson_slate",
    "brandSubtitle": "UPPERCASE 3-5 WORDS",
    "blueprintTag": "UPPERCASE BRAND · SYSTEM BLUEPRINT",
    "domainOrWindowTitle": "clean domain e.g. brand.com or app title",
    "pillars": [
      { "title": "2-3 words", "subtitle": "3-5 words", "tone": "primary" },
      { "title": "2-3 words", "subtitle": "3-5 words", "tone": "accent" },
      { "title": "2-3 words", "subtitle": "3-5 words", "tone": "green" }
    ],
    "sidebarItems": ["4 to 5 short nav items"],
    "topActionLabel": "2-3 word top CTA",
    "heroHeadline": "bold 6-10 word plain headline",
    "heroTags": ["tag 1", "tag 2", "tag 3"],
    "modeLabel": "2-4 word section title",
    "modeTabs": ["3 to 4 short tab labels"],
    "subFilters": ["2 short filters"],
    "tiles": [
      { "title": "2-3 words", "subtitle": "3-6 short words", "priceOrMeta": "₦ price or short stat", "badge": "1-2 WORDS", "icon": "allowed icon", "actionLabel": "1-2 words" }
    ],
    "primaryCtaLabel": "2-4 word main CTA",
    "mobileScreen": {
      "title": "UPPERCASE SCREEN TITLE",
      "statusLeft": "2-3 words",
      "statusRight": "short e.g. Live",
      "headline": "2-4 words",
      "rows": [
        { "label": "2-3 words", "value": "2-3 short words", "active": true },
        { "label": "2-3 words", "value": "2-3 short words", "active": false },
        { "label": "2-3 words", "value": "2-3 short words", "active": false },
        { "label": "2-3 words", "value": "2-3 short words", "active": false }
      ],
      "footerStatus": "1 short line showing mobile-to-admin sync"
    },
    "systemCards": [
      { "title": "UPPERCASE MODULE 1", "description": "1 short sentence under 14 words", "kind": "approve_reject | action_button | dual_tiles | checklist", "accent": "primary", "items": ["2 short labels"] },
      { "title": "UPPERCASE MODULE 2", "description": "1 short sentence under 14 words", "kind": "dual_tiles | action_button | checklist", "accent": "accent", "items": ["2 short labels"] },
      { "title": "UPPERCASE MODULE 3", "description": "1 short sentence under 14 words", "kind": "checklist | dual_tiles", "accent": "green", "items": ["2 to 3 short labels"] }
    ]
  }
}

Return ONLY raw JSON (exact 3 pillars, 4 tiles, 4 mobileScreen rows, 3 systemCards).`;

  const userPrompt = `Project Type: ${projectType}
Spec: ${JSON.stringify(spec)}

Brief:
${transcript}`;

  const model = config.preview_model || 'google/gemini-3.8-flash';

  try {
    let raw = '';
    try {
      // Disable slow reasoning tokens on structured blueprint JSON for ~3x faster generation & ~45% lower credit cost
      raw = await callOpenRouterChat(
        apiKey,
        model,
        '',
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        1150,
        true
      );
    } catch {
      raw = await callOpenRouterChat(
        apiKey,
        model,
        '',
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        1150,
        false
      );
    }

    const parsed = safeJsonParseObject<Partial<PreviewBlueprint>>(raw);
    const blueprint = normalizePreviewBlueprint(parsed, spec, projectType);
    return {
      html: JSON.stringify(blueprint),
      blueprint,
      usedFallback: !parsed,
    };
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'generateFrontPreview fell back deterministically',
        error: err instanceof Error ? err.message : String(err),
      })
    );
    const blueprint = buildFallbackPreviewBlueprint(spec, projectType);
    return { html: JSON.stringify(blueprint), blueprint, usedFallback: true };
  }
}

export async function generateStage1WorkingPrototype(params: {
  apiKey?: string;
  config: PlatformConfigRow;
  projectType: ProjectType;
  projectTitle: string;
  ownerName: string;
  history: ScopingMessageRow[];
  spec: ExtractedSpec;
  engineerNotes?: string;
}): Promise<{ html: string; usedFallback: boolean }> {
  const { apiKey, config, projectType, projectTitle, ownerName, history, spec, engineerNotes } = params;

  const fallbackHtml = buildFallbackStage1WorkingHtml(projectTitle, ownerName, spec);
  if (!apiKey || !apiKey.trim()) {
    return { html: fallbackHtml, usedFallback: true };
  }

  const transcript = history
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join('\n')
    .slice(0, 6000);

  const systemPrompt = `You are a Principal Full-Stack Engineer at Aliax Services building a REAL, TESTABLE MULTI-SCREEN STAGE-1 WORKING PROTOTYPE for a paying Nigerian client ("${ownerName || 'Valued Client'}") who already paid their ₦5,000 kickoff commitment.

REQUIREMENTS:
1. Return ONE complete, standalone interactive HTML5 application (\`<!DOCTYPE html>...\`) with embedded CSS and rich vanilla JavaScript state — NO external images or CDNs, NO locked paywalls!
2. Unlike the earlier front preview, THIS IS THE REAL TESTABLE STAGE-1 PROTOTYPE:
   - Build 3 to 4 working interactive navigation tabs/screens that genuinely operate in-browser with realistic Nigerian sample data and interactive controls tailored to "${projectTitle}" (${projectType}):
     * Screen 1: Main Client / User Dashboard & Live Action (e.g., for CBT: actually selectable exam modes + interactive multi-question timed test with live grading; for Loan app: working loan calculator & borrower application form that adds real rows to the tracker; for Payroll: working salary/PAYE/Pension/NHF calculator & payslip preview; for E-Commerce/Service: live interactive catalog/booking cart & order tracker).
     * Screen 2: Secondary Core Workflow (e.g., Bulk Upload / Question Bank / Guarantor Verification / Staff Loan Deduction).
     * Screen 3: Admin & Permanent Records Ledger showing live entries updated when the user submits forms or completes actions in Screens 1–2!
3. Put "${projectTitle}" and "Prepared for ${ownerName || 'Project Owner'} · Stage-1 Interactive Build" cleanly in the app shell.
4. Mobile-first responsive UI (fits 360px phone screens cleanly and scales up nicely on laptops).
5. Keep the complete 3-screen interactive HTML+CSS+JS concise and fast — roughly 250 to 400 lines (10–18 KB total) using compact JavaScript data arrays and shared CSS classes rather than 60 KB of repetitive markup.
6. Return ONLY raw HTML starting with \`<!DOCTYPE html>\`.`;

  const userPrompt = `Project Title: ${projectTitle}
Owner Name: ${ownerName}
Project Type: ${projectType}
Spec: ${JSON.stringify(spec)}
Engineer Custom Notes: ${engineerNotes || 'Deliver clean, deeply functional multi-screen Stage-1 prototype covering all requested core flows.'}

Client Chat Transcript:
${transcript}`;

  const model = config.preview_model || 'google/gemini-3.8-flash';
  const effort = config.reasoning_effort || 'medium';

  try {
    const raw = await callOpenRouterChat(
      apiKey,
      model,
      effort,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      12288,
      false
    );
    const extracted = extractHtmlDocument(raw);
    if (!extracted || extracted.length < 700) {
      throw new Error('Stage-1 generator returned insufficient HTML');
    }
    return { html: extracted, usedFallback: false };
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'generateStage1WorkingPrototype fell back cleanly',
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return { html: fallbackHtml, usedFallback: true };
  }
}

function buildFallbackStage1WorkingHtml(
  projectTitle: string,
  ownerName: string,
  spec: ExtractedSpec
): string {
  const modules = spec.keyModules.length > 0 ? spec.keyModules : ['Core Intake', 'Operations Ledger', 'Admin Records'];
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(projectTitle)} — Stage-1 Working Build</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f3f6fa; color: #0f1b2e; }
  .app { max-width: 900px; margin: 0 auto; padding: 16px; }
  .header { background: #0d2142; color: #fff; padding: 18px 20px; border-radius: 16px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; }
  .badge { background: rgba(16,185,129,0.18); border: 1px solid rgba(16,185,129,0.45); color: #6ee7b7; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; }
  .tabs { display: flex; gap: 8px; margin: 14px 0; flex-wrap: wrap; }
  .tab { border: 1px solid #cbd5e1; background: #fff; padding: 10px 14px; border-radius: 10px; font-weight: 700; cursor: pointer; }
  .tab.active { background: #0d2142; color: #fff; border-color: #0d2142; }
  .card { background: #fff; border: 1px solid #dbe4f0; border-radius: 16px; padding: 18px; }
  .input { width: 100%; padding: 11px 12px; border: 1.5px solid #cbd5e1; border-radius: 10px; margin-bottom: 10px; font-size: 14px; }
  .btn { background: #10b981; color: #052e1e; border: none; padding: 12px 18px; border-radius: 10px; font-weight: 800; cursor: pointer; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
  th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #edf1f7; }
</style>
</head>
<body>
<div class="app">
  <div class="header">
    <div>
      <div style="font-size:11px;color:#9dc1ff;font-weight:700;text-transform:uppercase;">Prepared for ${escapeHtml(ownerName || 'Client')} · Stage-1 Interactive Build</div>
      <h1 style="margin:4px 0 0;font-size:20px;">${escapeHtml(projectTitle)}</h1>
    </div>
    <span class="badge">${escapeHtml(spec.scopeAssuranceBadge)}</span>
  </div>
  <div class="tabs">
    <button type="button" class="tab active" onclick="showTab('workspace', this)">1. Live Workspace</button>
    <button type="button" class="tab" onclick="showTab('records', this)">2. Permanent Admin Records</button>
    <button type="button" class="tab" onclick="showTab('modules', this)">3. Included Modules (${modules.length})</button>
  </div>
  <div id="tab-workspace" class="card">
    <h2 style="margin-top:0;font-size:17px;">Interactive Record &amp; Workflow Simulator</h2>
    <p style="font-size:13px;color:#475569;">Test adding a live entry below — it immediately updates the permanent Admin Records table in tab 2.</p>
    <input id="item-name" class="input" placeholder="Enter sample user, student, borrower, or order name" />
    <input id="item-detail" class="input" placeholder="Reference detail or amount (e.g. ₦25,000)" />
    <button type="button" class="btn" onclick="addEntry()">Save Live Test Entry</button>
    <p id="save-msg" style="font-size:12px;color:#047857;font-weight:700;display:none;margin-top:8px;">Entry saved to Admin Records!</p>
  </div>
  <div id="tab-records" class="card" style="display:none;">
    <h2 style="margin-top:0;font-size:17px;">Admin Permanent Records</h2>
    <table>
      <thead><tr><th>Entry</th><th>Detail</th><th>Status</th></tr></thead>
      <tbody id="records-body">
        <tr><td>Sample Verified Record</td><td>₦50,000 · Active</td><td>Confirmed</td></tr>
      </tbody>
    </table>
  </div>
  <div id="tab-modules" class="card" style="display:none;">
    <h2 style="margin-top:0;font-size:17px;">Configured Scope</h2>
    <ul>${modules.map((m) => `<li style="margin-bottom:8px;font-weight:600;">${escapeHtml(m)}</li>`).join('')}</ul>
  </div>
</div>
<script>
  function showTab(name, btn) {
    document.querySelectorAll('.tab').forEach(function(t){ t.classList.remove('active'); });
    btn.classList.add('active');
    ['workspace', 'records', 'modules'].forEach(function(id){
      document.getElementById('tab-' + id).style.display = id === name ? 'block' : 'none';
    });
  }
  function addEntry() {
    var name = document.getElementById('item-name').value.trim();
    var detail = document.getElementById('item-detail').value.trim();
    if (!name) return;
    var tr = document.createElement('tr');
    tr.innerHTML = '<td>' + name.replace(/</g,'&lt;') + '</td><td>' + (detail || 'Standard').replace(/</g,'&lt;') + '</td><td>Recorded Live</td>';
    document.getElementById('records-body').prepend(tr);
    document.getElementById('item-name').value = '';
    document.getElementById('item-detail').value = '';
    document.getElementById('save-msg').style.display = 'block';
  }
</script>
</body>
</html>`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
