import type {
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

export function buildFallbackPreviewBlueprint(
  spec: ExtractedSpec,
  projectType: ProjectType
): PreviewBlueprint {
  const brand = (spec.businessName || spec.projectTitle || 'Custom Business System').trim();
  const textContext = `${brand} ${spec.industry} ${spec.coreSummary} ${spec.keyModules.join(' ')}`.toLowerCase();

  if (textContext.includes('school') || textContext.includes('cbt') || textContext.includes('waec') || textContext.includes('exam')) {
    return {
      __type: 'aliax_preview_blueprint_v1',
      brandName: brand,
      tagline: 'Offline School CBT & Past Questions Suite',
      accentColor: 'emerald',
      surfaceTheme: 'dark',
      statusBadge: 'Offline Ready',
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
      primaryActionLabel: `Unlock Full ${brand} System`,
    };
  }

  if (textContext.includes('loan') || textContext.includes('lender') || textContext.includes('credit') || textContext.includes('repay')) {
    return {
      __type: 'aliax_preview_blueprint_v1',
      brandName: brand,
      tagline: 'Mobile Loan Origination & Repayment Ledger',
      accentColor: 'blue',
      surfaceTheme: 'dark',
      statusBadge: 'PWA Installable',
      scopeGuarantee: spec.scopeAssuranceBadge || 'Borrower KYC, Guarantors & Automated Ledger Included',
      heroMetric: { label: 'Active Loan Book', value: '₦4,850,000', delta: '96.4% On-Time' },
      quickStats: [
        { label: 'KYC Check', value: 'BVN + ID' },
        { label: 'Alerts', value: 'WhatsApp' },
      ],
      views: [
        {
          id: 'borrowers',
          label: 'Borrowers',
          headline: 'Fast Credit Application',
          description: 'Installable mobile web app built to bypass store blocks.',
          items: [
            { title: 'Submit Loan Request', subtitle: 'Capture bank statement, ID photo, and salary slip', badge: '3-Min KYC', actionLabel: 'Open Form' },
            { title: 'Guarantor Sign-Off', subtitle: 'Verified phone OTP and guarantor address log', badge: 'Mandatory', actionLabel: 'Verify' },
            { title: 'Repayment Countdown', subtitle: 'Live due dates and one-tap virtual account pay', badge: 'Auto Track', actionLabel: 'Pay Due' },
          ],
        },
        {
          id: 'approval',
          label: 'Approval Desk',
          headline: 'Disbursement Controls',
          description: 'Approve limits, check risk flags, and release capital cleanly.',
          items: [
            { title: 'Pending Queue (6)', subtitle: 'Inspect income ratio and guarantor confirmation', badge: 'Review', actionLabel: 'Inspect' },
            { title: 'One-Tap Disburse', subtitle: 'Record bank payout and trigger repayment schedule', badge: 'Audit Log', actionLabel: 'Approve' },
            { title: 'Overdue Watchlist', subtitle: 'Auto-send polite WhatsApp reminders before penalty', badge: 'Daily Sync', actionLabel: 'Send Alert' },
          ],
        },
        {
          id: 'ledger',
          label: 'Ledger',
          headline: 'Permanent Financial Records',
          description: 'Reconcile repayments, interest earned, and agent collections.',
          items: [
            { title: 'Monthly Collections', subtitle: 'Compare expected vs received inflows per branch', badge: 'Live Ledger', actionLabel: 'Open' },
            { title: 'Manual Transfer Match', subtitle: 'Confirm bank alerts with uploaded receipt photo', badge: 'Verified', actionLabel: 'Confirm' },
            { title: 'Export Loan Book', subtitle: 'Download full Excel audit log for partners', badge: 'CSV / PDF', actionLabel: 'Export' },
          ],
        },
      ],
      primaryActionLabel: `Launch Full ${brand} System`,
    };
  }

  const modules =
    spec.keyModules.length >= 3
      ? spec.keyModules
      : ['Customer Intake & Requests', 'Instant Order & Status Tracking', 'Admin Records & Payment Verification'];
  const isWebsiteOnly = projectType === 'website';

  return {
    __type: 'aliax_preview_blueprint_v1',
    brandName: brand,
    tagline: isWebsiteOnly ? 'Client Portal & Booking System' : 'Live Mobile & Admin Operations Hub',
    accentColor: 'emerald',
    surfaceTheme: 'dark',
    statusBadge: isWebsiteOnly ? 'Mobile Web Ready' : 'Live System',
    scopeGuarantee: spec.scopeAssuranceBadge || 'Full Customer Flow, Admin Records & Payments Included',
    heroMetric: {
      label: isWebsiteOnly ? 'Monthly Requests' : 'Live Daily Activity',
      value: isWebsiteOnly ? '148 Active' : '₦1,240,000',
      delta: 'Real-Time Sync',
    },
    quickStats: [
      { label: 'Access', value: isWebsiteOnly ? 'Browser + Mobile' : 'Phone + Admin' },
      { label: 'Records', value: 'Cloud Saved' },
    ],
    views: [
      {
        id: 'front',
        label: 'Front Hub',
        headline: `${brand} Client View`,
        description: spec.coreSummary || 'Clean customer interface built for fast mobile conversion.',
        items: [
          { title: modules[0], subtitle: `Primary intake designed for ${spec.targetUsers}`, badge: 'Live Flow', actionLabel: 'Open' },
          { title: modules[1] || 'Instant Quote & Checkout', subtitle: 'Automatic receipt and WhatsApp confirmation', badge: 'Fast Pay', actionLabel: 'Try Flow' },
          { title: modules[2] || 'Customer Tracking Portal', subtitle: 'Check live status without calling support', badge: '24/7 Sync', actionLabel: 'Track' },
        ],
      },
      {
        id: 'admin',
        label: 'Admin Desk',
        headline: 'Owner Control Panel',
        description: 'Review incoming jobs, verify transfers, and control staff access.',
        items: [
          { title: 'Incoming Queue', subtitle: 'Approve, update status, or assign jobs from your phone', badge: 'Real-Time', actionLabel: 'Manage' },
          { title: 'Permanent Record Ledger', subtitle: 'Search full customer and transaction history anytime', badge: 'Locked Safe', actionLabel: 'View Logs' },
          { title: 'Staff & Role Permissions', subtitle: 'Control exactly what attendants or managers can edit', badge: 'Audit Trail', actionLabel: 'Set Rules' },
        ],
      },
      {
        id: 'payments',
        label: 'Payments',
        headline: 'Checkout & Notifications',
        description: 'Accept bank transfer, Paystack cards, or manual receipt verification.',
        items: [
          { title: 'Direct Transfer Verify', subtitle: 'Upload receipt or match instant Paystack webhook', badge: 'NGN Ready', actionLabel: 'Verify' },
          { title: 'Automated WhatsApp Alerts', subtitle: 'Notify owner and customer immediately on payment', badge: 'Zero Delay', actionLabel: 'Configure' },
          { title: 'Daily Revenue Report', subtitle: 'Track net totals and pending balances clearly', badge: 'Auto Tally', actionLabel: 'Open Report' },
        ],
      },
    ],
    primaryActionLabel: `Unlock Full ${brand} Build`,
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

  if (validViews.length < 2) {
    return fallback;
  }

  const quickStats =
    Array.isArray(candidate.quickStats) && candidate.quickStats.length >= 2
      ? candidate.quickStats.slice(0, 2).map((s) => ({
          label: String(s?.label || 'Mode').trim().slice(0, 20),
          value: String(s?.value || 'Active').trim().slice(0, 24),
        }))
      : fallback.quickStats;

  return {
    __type: 'aliax_preview_blueprint_v1',
    brandName: String(candidate.brandName || fallback.brandName).trim().slice(0, 56),
    tagline: String(candidate.tagline || fallback.tagline).trim().slice(0, 72),
    accentColor: clampAccentColor(candidate.accentColor),
    surfaceTheme: candidate.surfaceTheme === 'light' ? 'light' : 'dark',
    statusBadge: String(candidate.statusBadge || fallback.statusBadge).trim().slice(0, 24),
    scopeGuarantee: String(candidate.scopeGuarantee || fallback.scopeGuarantee).trim().slice(0, 96),
    heroMetric: {
      label: String(candidate.heroMetric?.label || fallback.heroMetric.label).trim().slice(0, 32),
      value: String(candidate.heroMetric?.value || fallback.heroMetric.value).trim().slice(0, 24),
      delta: String(candidate.heroMetric?.delta || fallback.heroMetric.delta).trim().slice(0, 30),
    },
    quickStats,
    views: validViews,
    primaryActionLabel: String(candidate.primaryActionLabel || fallback.primaryActionLabel)
      .trim()
      .slice(0, 48),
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
  const projectTitle = spec.businessName || spec.projectTitle || 'Custom Business System';

  if (!apiKey || !apiKey.trim()) {
    const blueprint = buildFallbackPreviewBlueprint(spec, projectType);
    return { html: JSON.stringify(blueprint), blueprint, usedFallback: true };
  }

  const transcript = history
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join('\n')
    .slice(0, 3500);

  const systemPrompt = `You are a Principal Product Architect designing a sleek, domain-specific mobile software preview blueprint for "${projectTitle}".
Return ONLY valid JSON matching the exact schema below. Keep strings short, authentic to Nigerian business reality (e.g. NGN ₦, WAEC/NECO/UTME, Paystack, BVN/PIN where relevant), and tailored 100% to their exact discussion.

JSON SCHEMA:
{
  "brandName": "${projectTitle}",
  "tagline": "3-7 word positioning line",
  "accentColor": "emerald | blue | amber | teal | rose",
  "surfaceTheme": "dark",
  "statusBadge": "2-word badge e.g. Offline Ready or Live System",
  "scopeGuarantee": "${spec.scopeAssuranceBadge || 'Full Custom Modules & Admin Controls Included'}",
  "heroMetric": { "label": "2-4 words", "value": "realistic metric e.g. 12,400+ or ₦2.4M", "delta": "2-4 word subnote" },
  "quickStats": [
    { "label": "1-2 words", "value": "2-3 words" },
    { "label": "1-2 words", "value": "2-3 words" }
  ],
  "views": [
    {
      "id": "tab1",
      "label": "short tab 1-2 words",
      "headline": "2-4 word screen title",
      "description": "1 crisp sentence under 14 words",
      "items": [
        { "title": "2-4 words", "subtitle": "5-10 words concrete action", "badge": "1-2 words", "actionLabel": "1-2 words" }
      ]
    }
  ],
  "primaryActionLabel": "Unlock Full ${projectTitle} System"
}

RULES:
- Provide exactly 3 views (e.g. Core User Flow, Admin / Staff Desk, Payments & Access) with exactly 3 items each.
- Keep JSON clean and compact with zero markdown wrapper or commentary.`;

  const userPrompt = `Project Type: ${projectType}
Spec: ${JSON.stringify(spec)}

Conversation:
${transcript}`;

  const model = config.preview_model || 'google/gemini-3.8-flash';

  try {
    let raw = '';
    try {
      raw = await callOpenRouterChat(
        apiKey,
        model,
        'low',
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        1400,
        true
      );
    } catch {
      raw = await callOpenRouterChat(
        apiKey,
        model,
        'low',
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        1400,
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
