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
  ScopingPillars,
} from '../types';
import {
  buildInstantBlueprint,
  detectPreferredPalette,
  extractClientSignals,
  resolveTargetMarket,
  runInstantScopingTurn,
} from './instantEngine';

export interface ScopingTurnResult {
  reply: string;
  replies: string[];
  suggestedReplies: string[];
  readinessPercent: number;
  isReadyForPreview: boolean;
  extractedSpec: ExtractedSpec;
  usedFallback: boolean;
  engineSource?: 'openrouter' | 'fast_path' | 'fallback';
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

function unwrapParsedObject<T>(val: unknown): T | null {
  if (Array.isArray(val)) {
    return val[0] && typeof val[0] === 'object' ? (val[0] as T) : null;
  }
  return val && typeof val === 'object' ? (val as T) : null;
}

function safeJsonParseObject<T>(rawText: string): T | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  try {
    return unwrapParsedObject<T>(JSON.parse(trimmed));
  } catch {
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch?.[1]) {
      try {
        return unwrapParsedObject<T>(JSON.parse(fenceMatch[1].trim()));
      } catch {
        // continue
      }
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return unwrapParsedObject<T>(JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)));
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
  maxTokens?: number,
  useJsonFormat = false,
  timeoutMs = 12000
): Promise<string> {
  const body: Record<string, unknown> = {
    model,
    messages,
    temperature: 0.55,
  };

  if (typeof maxTokens === 'number' && maxTokens > 0) {
    body.max_tokens = maxTokens;
  }

  if (reasoningEffort === 'none' || reasoningEffort === 'off') {
    body.reasoning = { enabled: false };
  } else if (reasoningEffort && ['low', 'medium', 'high'].includes(reasoningEffort)) {
    body.reasoning = { effort: reasoningEffort };
  }

  if (/gpt-oss/i.test(model)) {
    const resolvedEffort =
      reasoningEffort && ['low', 'medium', 'high'].includes(reasoningEffort) ? reasoningEffort : 'low';
    body.reasoning = { effort: resolvedEffort, exclude: true };
    body.provider = {
      only: ['CoreWeave', 'DeepInfra', 'Amazon Bedrock'],
      order: ['CoreWeave', 'DeepInfra', 'Amazon Bedrock'],
      require_parameters: useJsonFormat,
      allow_fallbacks: true,
    };
  }

  if (useJsonFormat) {
    body.response_format = { type: 'json_object' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': 'https://build.aliax.xyz',
        'X-Title': 'Aliax Services Engineering Desk',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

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
    scopingPillars: next.scopingPillars ?? prev.scopingPillars,
    scopingSource: next.scopingSource ?? prev.scopingSource,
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

function resolveReasoningForModel(model: string, preferred: 'off' | 'low' | 'medium' | 'high'): string {
  // Gemini 3.8 Flash and gpt-oss models reject reasoning.enabled=false on OpenRouter; lowest allowed is 'low'.
  // Gemini 2.5 Flash Lite & 3.1 Flash Lite support reasoning.enabled=false (0 reasoning tokens!).
  if (preferred === 'off' && (/gemini-3\.[678]-flash/i.test(model) || /gpt-oss/i.test(model))) {
    return 'low';
  }
  return preferred;
}

function isAbortOrHardFailure(err: unknown): boolean {
  if (!err) return false;
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    name === 'AbortError' ||
    /abort|timed?\s*out|401|402|403|429|502|503|504|insufficient credits|rate limit/i.test(msg)
  );
}

const GENERIC_PLACEHOLDER_NAME_RE =
  /^(?:verve\s+platform|apex\s+hub|nova\s*app|think\s+hub|my\s+business|custom\s+(?:mobile\s+)?app|custom\s+website|untitled|project\s+name|app\s+name|your\s+app|your\s+website|business\s+app|business\s+hub)$/i;

const STALLING_PHRASES = new Set([
  'let me think',
  'i m thinking',
  'im thinking',
  'ok i m thinking',
  'okay i m thinking',
  'i m still thinking',
  'im still thinking',
  'still thinking',
  'thinking',
  'hold on',
  'wait',
  'wait a sec',
  'wait a second',
  'one sec',
  'one second',
  'give me a minute',
  'give me a moment',
  'give me a sec',
  'not sure',
  'i don t know',
  'idk',
  'i dont know',
  'i don t understand',
  'i dont understand',
  'no idea',
  'hmm',
  'hmmm',
  'uhh',
  'uh',
  'um',
  'umm',
  'nothing yet',
  'nothing',
  'ok',
  'okay',
  'yes',
  'no',
  'test',
  'testing',
  'hello',
  'hi',
  'hey',
  'none',
]);

const DOMAIN_OR_ACTION_WORD_RE =
  /\b(?:store|shop|app|site|website|web|portal|school|cbt|exam|church|mosque|clinic|hospital|pharmacy|laundry|food|restaurant|catering|bakery|delivery|dispatch|logistics|loan|bank|thrift|ajo|esusu|estate|hotel|shortlet|booking|salon|beauty|fashion|tailor|gym|event|ticket|blog|portfolio|inventory|payroll|pos|market|sell|selling|buy|buying|order|ordering|book|booking|track|tracking|pay|payment|learn|learning|student|patient|customer|driver|rider|shoe|shoes|cloth|clothes|phone|car|auto|agro|farm|property|rent|rental|real\s*estate|software|service|services|consult|consulting|news|media|music|video|fitness|travel|flight|crypto|wallet|savings|fintech)\b/i;

export function isStallingOrNonAnswer(text: string, prevPillars?: ScopingPillars): boolean {
  const cleaned = text
    .toLowerCase()
    .replace(/['’]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return true;
  if (STALLING_PHRASES.has(cleaned)) return true;

  if (prevPillars?.access) {
    return false;
  }

  if (
    prevPillars?.actions &&
    /\b(?:pay|payment|transfer|free|pin|pins|online|cash|delivery|nigeria|international|local)\b/i.test(cleaned)
  ) {
    return false;
  }

  const words = cleaned.split(' ').filter(Boolean);
  if (words.length <= 2 && !DOMAIN_OR_ACTION_WORD_RE.test(cleaned)) {
    return true;
  }
  return false;
}

// 100% STATIC cacheable system prompt (~580 tokens) — zero per-user variables inside system message!
const COMPACT_SCOPING_SYSTEM = `You are a calm, sharp Principal Engineer at Aliax Services scoping a mobile app or website on a phone.
Tone & English Rules:
- Warm, direct, plain everyday English that any regular person understands instantly.
- ZERO tech jargon ("approval chain", "permissions", "fulfillment", "reconciliation", "PWA", "FCCPC", "workflow", "architecture", "modules", "stakeholders") inside user-facing replies r.
- ZERO hype or filler ("Great idea", "Awesome", "Amazing", "Wonderful", "Perfect", "Understood", "sir", "boss", "Your blueprint is ready", em-dashes, bullets).
- NEVER start with "Sure,", "Okay", "Got it", "I understand", "We will build", "Confirming:", or "is noted".
- Never assume they own a business; say "this app/website/project" or "people using it". Never quote prices.
- Use geo/mkt silently (never say "I see you are in X"). Match currency/examples to mkt (₦ NG, £ GB, $ US/INTL, GH₵ GH, KSh KE).
- Output ONLY minified JSON: {"r":["line1","optional Q"],"q":[],"c":{"idea":false,"actions":false,"access":false,"name":false},"n":"","ind":"","plt":"","s":"","m":[]}
  * ind: crisp 2-4 word industry/category label (e.g. "Education & Offline CBT", "Fashion E-Commerce", "Church & Community").
  * plt: crisp platforms label (e.g. "Android, Tablets & Lab PCs", "Mobile-First Web Platform").
  * s: crisp 1-2 sentence plain summary of ALL confirmed user details so far.
  * m: 3-6 concrete planned feature labels tailored to their real answers.
  * n: ONLY filled when user explicitly gave a real brand/school/app name OR after Pillars 1-3 are all true and user said "I don't have a name yet" (in which case invent a crisp, domain-authentic 2-word working name like "ExamCore CBT" or "EduLab Offline").
- r: 1 or 2 short sentences (8-22 words each). Always end with ONE clear question when c.name=false.
- Price-fishing: If user asks price/cost first, explain calmly in 1 plain sentence that cost depends on what the project needs to do (simple showcase vs online orders, bookings, or payments), then ask ONE simple question about their idea. Keep c.idea=false if idea is not yet clear.

Question Intelligence (CRITICAL):
- Act like a sharp Principal Engineer, NOT a clueless chatbot. NEVER ask obvious questions that every app in that category already does (e.g., never ask if CBT students view questions/results, never ask if store customers browse products, never ask if users log in).
- If the user's message already covers both what the app does AND how people use it (for example: offline school CBT with WAEC/NECO/UTME past questions and computer labs), set BOTH c.idea=true and c.actions=true immediately and ask ONE genuinely useful operational question (such as how teachers upload exams, or how students get access — PINs, school accounts, or payments)!
- NEVER repeat or rephrase a question already asked earlier in this chat. Read pillars= first: idea:1,actions:0 -> ask the one useful actions question; idea:1,actions:1,access:0 -> ask ONE access/payment question (and if the user already answered it, set c.access=true); access:1,name:0 -> ask the name question. Ask only ONE question per turn.
- NEVER ask the user to confirm something they just told you (e.g. after "scratch PINs, no online payment" do NOT ask "will students use PINs?"). Accept it, update c, and move to the next pillar's question.
- A first message that says what the app is AND how it is used (e.g. "offline app for my school with WAEC/NECO/UTME past questions to run our CBT") means c.idea=true AND c.actions=true right away; your ONE question is then about access (how students get in / pay).
- Worked example (school CBT): Turn1 user describes offline CBT -> c={idea:true,actions:true,access:false,name:false}, r=["Your school will run offline CBT with past WAEC, NECO and UTME papers.","How will students get access: school accounts, scratch PINs, or payment?"]. Turn2 user says "scratch PINs, no online payment" -> c.access=true, r=["What name should appear on this mobile app?"], q=["I don't have a name yet"]. Turn3 user says "I don't have a name yet" -> c.name=true, n="ExamCore CBT", r=["We'll use ExamCore CBT as a working name for now, and you can change it anytime.","Open your preview below to see how it comes together."], q=[].
- If the user's reply does not answer the pending question (talks about something else), keep that pillar false and briefly re-ask it in different words, once.
- c is CUMULATIVE truth across the whole chat, not just this turn: if ANY earlier or current user message already described the idea or what people do inside the app (take tests, upload questions, sync scores, order items), those flags are true. Never ask again about something already stated; when you are unsure whether actions is covered, assume it is and ask the access question instead.
- Only ask for the project name ONCE c.idea, c.actions, and c.access are all true and n is still empty. When asking for the name, ask: "What name should appear on this <mobile app/website/website and app>?" with q:["I don't have a name yet"].

Strict Sequential Pillars (update boolean checklist c ONLY from real verified user info):
1. c.idea: Set true ONLY once the user actually describes what their app/website is for and who uses it (e.g. selling shoes, school CBT, clinic booking, laundry pickup).
   - If the user is stalling, thinking, confused, or gave no real project info ("Let me think", "I'm still thinking", "hold on", "My business", "idk"):
     * Keep c.idea=false (and actions=false, access=false, name=false).
     * IMPORTANT: a tapped starter chip ("Sell products online", "Take bookings", "Share info & services", "Track orders or records") IS a real answer: set c.idea=true and ask ONE specific actions question. If the turn has hint=user_already_answered_idea, you MUST set c.idea=true and NEVER say "Take your time" again. Use stall replies ONLY for true stalling and never twice in a row.
     * Respond calmly and patiently in 1-2 short everyday sentences (e.g. "Take your time.", "Whenever you're ready, tell me in plain words what you want this website to help people do.").
     * Offer 3 helpful everyday starter chips in q (e.g. ["Sell products online","Take bookings","Share info & services"]) ONLY when c.idea=false.
     * NEVER ask about payments, bank transfers, or project names while c.idea=false!
     * NEVER invent a working name or generic modules (leave n="", ind="", plt="", s="", m=[]) while c.idea=false!
2. c.actions: Set true ONLY once c.idea=true AND you know the main thing users or staff do inside it day-to-day. Until c.actions=true, ONLY ask 1 simple question about main actions!
3. c.access: Set true ONLY once c.idea=true AND c.actions=true were ALREADY true in pillars= at the start of this turn AND the user's latest message actually answers how people get access / pay (or no payment needed). NEVER set c.access=true on the same turn you first ask the access question. Never set c.name=true or fill n until pillars= already shows access:1.
   - If mkt_clarify=1, ask who will mainly use and pay on it with q=[local_chip,"Nigeria (₦)","International ($)"].
   - Else ask ONE simple question relevant ONLY to their idea (for example: will people pay inside it, send bank transfers, use scratch PINs, or is no payment needed?).
4. c.name: Set true ONLY once c.idea=true AND c.actions=true AND c.access=true AND the user gave a real brand name OR tapped "I don't have a name yet".
   - If unnamed after Pillars 1-3 are all true, ask: "What name should appear on this <mobile app/website/website and app>?" with q=["I don't have a name yet"].
   - ONLY when Pillars 1-3 are ALL true and user says they don't have a name yet (or asks you to pick), invent ONE crisp, authentic 2-word brand name tailored to their REAL idea (NEVER generic like "Think Hub", "Verve Platform", "Apex Hub", "Custom App", or "NovaApp"), set n=<invented name>, c.name=true, q=[], r=["We'll use <invented name> as a working name for now, and you can change it anytime.","Open your preview below to see how it comes together."].
- n MUST stay "" while c.idea=false or c.actions=false or c.access=false unless the user explicitly named their project.`;

function recoverExactBrandCasing(
  rawAiName: string,
  userMessages: string[],
  deterministicName: string
): string {
  const trimmed = rawAiName.trim();
  if (!trimmed) return deterministicName;

  // If deterministic extractor captured a fuller multi-word name containing the truncated AI name (e.g. "St" vs "St. Jude Model...")
  if (
    deterministicName &&
    deterministicName.length > trimmed.length &&
    deterministicName.toLowerCase().startsWith(trimmed.toLowerCase())
  ) {
    return deterministicName;
  }

  const needleLower = trimmed.toLowerCase();
  const needleCompact = needleLower.replace(/\s+/g, '');

  for (const msg of userMessages) {
    const lower = msg.toLowerCase();
    const directIdx = lower.indexOf(needleLower);
    if (directIdx >= 0) {
      return msg.slice(directIdx, directIdx + trimmed.length).trim();
    }

    if (needleCompact.length >= 3) {
      let compact = '';
      const origIndices: number[] = [];
      for (let i = 0; i < msg.length; i++) {
        if (!/\s/.test(msg[i])) {
          compact += msg[i].toLowerCase();
          origIndices.push(i);
        }
      }
      const compactIdx = compact.indexOf(needleCompact);
      if (compactIdx >= 0) {
        const startOrig = origIndices[compactIdx];
        const endOrig = origIndices[compactIdx + needleCompact.length - 1];
        const extracted = msg.slice(startOrig, endOrig + 1).trim();
        if (extracted) return extracted;
      }
    }
  }

  if (
    deterministicName &&
    deterministicName.replace(/\s+/g, '').toLowerCase() === needleCompact
  ) {
    return deterministicName;
  }

  return trimmed;
}

// Number of earlier assistant turns that were pure stalling responses ("Take your time", "Whenever you're ready")
function substantivePriorStalls(history: ScopingMessageRow[]): number {
  return history.filter((m) => m.role === 'assistant' && /take your time|whenever you'?re ready/i.test(m.content)).length;
}

export async function runScopingTurn(params: {
  apiKey?: string;
  config: PlatformConfigRow;
  projectType: ProjectType;
  history: ScopingMessageRow[];
  userMessage: string;
  prevSpec: ExtractedSpec;
  prevReadiness?: number;
  visitorCountry?: string;
  alreadyReady?: boolean;
}): Promise<ScopingTurnResult> {
  const {
    apiKey,
    config,
    projectType,
    history,
    userMessage,
    prevSpec,
    prevReadiness = 25,
    visitorCountry = 'NG',
    alreadyReady = false,
  } = params;
  const substantivePriorTurns = history.filter(
    (m) => m.role === 'user' && !OPENING_PRESET_MESSAGES.has(m.content.trim())
  ).length;
  const userTurnNumber = substantivePriorTurns + 1;

  if (config.ai_mode === 'instant_only' || !apiKey || !apiKey.trim()) {
    // Emergency/offline mode: only trust pillar labels that live AI saved earlier
    const trustAi = prevSpec.scopingSource === 'ai';
    const offlineTurn = runInstantScopingTurn({
      userMessage,
      history,
      projectType,
      prevSpec,
      visitorCountry,
      forceFinalizeNameOnly: alreadyReady,
      trustPrevPillars: trustAi,
    });
    return {
      ...offlineTurn,
      extractedSpec: trustAi
        ? { ...offlineTurn.extractedSpec, scopingSource: 'ai' as const }
        : offlineTurn.extractedSpec,
      engineSource: 'fallback',
    };
  }

  const prevPillars: ScopingPillars = prevSpec.scopingPillars || {
    idea: false,
    actions: false,
    access: false,
    name: false,
  };
  const stalling = isStallingOrNonAnswer(userMessage, prevPillars);

  const prevAssistantContent =
    history.length > 0 && history[history.length - 1].role === 'assistant'
      ? history[history.length - 1].content
      : '';
  const isAnsweringNamePrompt =
    /\bwhat name\b|\bname should appear\b|\bproject name\b|\bput on this project\b|\bshort (?:project or brand )?name\b|\bwhat is the name\b|\bname for this\b/i.test(
      prevAssistantContent
    );
  const isNoNameResponse =
    /\b(don'?t|do not|no|haven'?t|not yet)\b.*\bname\b|\bno name\b|\bsuggest one\b|\byou pick\b|\bpick one\b|\bgenerate one\b|\bany name\b/i.test(
      userMessage.trim()
    );
  const canFinalizeName = prevPillars.access || prevReadiness >= 80;

  // Zero-cost fast-path ONLY for alreadyReady === true (post-blueprint extra note saved cleanly without touching businessName or calling instantEngine)
  if (alreadyReady) {
    const readyReplies = [
      `Note saved for ${prevSpec.businessName || prevSpec.projectTitle || 'your project'}.`,
      'Open your preview below to review the updated layout.',
    ];
    return {
      reply: readyReplies.join('\n\n'),
      replies: readyReplies,
      suggestedReplies: [],
      readinessPercent: 100,
      isReadyForPreview: true,
      extractedSpec: {
        ...prevSpec,
        scopingPillars: {
          idea: true,
          actions: true,
          access: true,
          name: Boolean(prevSpec.businessName || prevSpec.scopingPillars?.name),
        },
      },
      usedFallback: false,
      engineSource: 'fast_path',
    };
  }

  const typeLabel =
    projectType === 'mobile_app'
      ? 'Mobile App'
      : projectType === 'website'
      ? 'Website'
      : 'Website + Mobile App';

  const market = resolveTargetMarket(visitorCountry, [
    ...history,
    { role: 'user', content: userMessage },
  ]);

  // Keep full 3-turn conversational memory with strictly alternating roles (coalescing multi-bubble assistant rows)
  const rawHistory = history
    .slice(-10)
    .filter(
      (m) =>
        !OPENING_PRESET_MESSAGES.has(m.content.trim()) &&
        !(m.role === 'assistant' && m.content.trim().toLowerCase() === 'okay')
    );
  const recentHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (const m of rawHistory) {
    const cleanText = m.content.trim().slice(0, 280);
    if (!cleanText) continue;
    const prev = recentHistory[recentHistory.length - 1];
    if (prev && prev.role === m.role) {
      prev.content = `${prev.content} ${cleanText}`.slice(0, 460);
    } else {
      recentHistory.push({ role: m.role, content: cleanText });
    }
  }
  // Ensure history starts on a user message for strict Gemini turn alternation
  while (recentHistory.length > 0 && recentHistory[0].role !== 'user') {
    recentHistory.shift();
  }

  const localChipHint = market.needsClarification
    ? `|mkt_clarify=1|local_chip=Local (${market.label} · ${market.currencySymbol})`
    : '|mkt_clarify=0';
  // Starter chips we ourselves offered are REAL answers; and after repeated non-stalling answers the AI must move on (no endless "Take your time" loops)
  const STARTER_CHIPS = new Set(['sell products online', 'take bookings', 'share info & services', 'track orders or records']);
  const tappedStarterChip = STARTER_CHIPS.has(userMessage.trim().toLowerCase());
  const forceIdea = !prevPillars.idea && !stalling && (tappedStarterChip || userTurnNumber >= 3 || (userTurnNumber >= 2 && substantivePriorStalls(history) >= 1));
  const ideaHint = forceIdea ? '|hint=user_already_answered_idea:set c.idea=true,ask ONE specific actions question,no take-your-time' : '';
  const compactUserTurn = `pillars=idea:${prevPillars.idea ? 1 : 0},actions:${prevPillars.actions ? 1 : 0},access:${prevPillars.access ? 1 : 0},name:${prevPillars.name ? 1 : 0}|type=${typeLabel}|geo=${visitorCountry}|mkt=${market.code}|cur=${market.currencySymbol}${localChipHint}${ideaHint}|name=${prevSpec.businessName || ''}\n${userMessage.trim()}`;

  const chatMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: COMPACT_SCOPING_SYSTEM },
    ...recentHistory,
    { role: 'user', content: compactUserTurn },
  ];

  const model = config.scoping_model || 'openai/gpt-oss-20b';
  const reasoning = resolveReasoningForModel(model, 'medium'); // medium reasoning: measurably fewer labeling slips than low (8/8 vs 7/10 on CBT replay)
  const scopingMaxTokens = /gpt-oss|gemini-3\.[678]-flash/i.test(model) ? 2500 : 1200;

  try {
    let rawContent = '';
    try {
      rawContent = await callOpenRouterChat(apiKey, model, reasoning, chatMessages, scopingMaxTokens, true, 18000);
    } catch (firstErr) {
      if (isAbortOrHardFailure(firstErr)) throw firstErr;
      rawContent = await callOpenRouterChat(apiKey, model, reasoning, chatMessages, scopingMaxTokens, false, 12000);
    }

    const parsed = safeJsonParseObject<{
      r?: string[] | string;
      q?: string[];
      c?: {
        idea?: boolean;
        actions?: boolean;
        access?: boolean;
        name?: boolean;
      };
      p?: number;
      ok?: boolean;
      n?: string;
      ind?: string;
      plt?: string;
      s?: string;
      m?: string[];
      // Backward-compatible legacy keys
      reply?: string;
      replies?: string[];
      suggestedReplies?: string[];
      readinessPercent?: number;
      isReadyForPreview?: boolean;
      extractedSpec?: Partial<ExtractedSpec>;
    }>(rawContent);

    const rawReplies = Array.isArray(parsed?.r)
      ? parsed.r.filter((s): s is string => typeof s === 'string' && Boolean(s.trim())).slice(0, 2)
      : typeof parsed?.r === 'string' && parsed.r.trim()
      ? [parsed.r.trim()]
      : Array.isArray(parsed?.replies)
      ? parsed.replies.filter((s): s is string => typeof s === 'string' && Boolean(s.trim())).slice(0, 2)
      : parsed?.reply
      ? [parsed.reply]
      : [];

    if (!parsed || rawReplies.length === 0) {
      throw new Error(`Malformed JSON from scoping model: ${rawContent.slice(0, 200)}`);
    }

    let cleanedReplies = rawReplies.map(normalizeHighStatusBubble).filter(Boolean);
    if (cleanedReplies.length === 2) {
      const first = cleanedReplies[0];
      const second = cleanedReplies[1];
      if (first.toLowerCase().endsWith(second.toLowerCase())) {
        const stripped = first.slice(0, first.length - second.length).trim();
        cleanedReplies = stripped ? [stripped, second] : [second];
      }
    }

    const hasChecklistC = Boolean(parsed.c && typeof parsed.c === 'object');

    // Guard against AI inventing placeholder names or treating conversational sentences as names
    const userMessagesDesc = [
      userMessage,
      ...history
        .filter((m) => m.role === 'user' && !OPENING_PRESET_MESSAGES.has(m.content.trim()))
        .map((m) => m.content)
        .reverse(),
    ];
    const userCorpusLower = userMessagesDesc.join(' ').toLowerCase();
    const userCorpusCompact = userCorpusLower.replace(/\s+/g, '');
    const nameFromAiReply =
      rawReplies
        .join(' ')
        .match(/\buse\s+["“'‘]?([A-Za-z0-9][A-Za-z0-9&.\- ]{1,40}?)["”'’]?\s+as\s+(?:a|the|your)\s+working\s+name/i)?.[1] || '';
    let aiNameCandidate = parsed.n || parsed.extractedSpec?.businessName || nameFromAiReply;
    if (
      !aiNameCandidate.trim() &&
      !stalling &&
      prevPillars.access &&
      !prevSpec.businessName &&
      isNoNameResponse &&
      (isAnsweringNamePrompt || prevPillars.access)
    ) {
      // Live AI labeled the turn but forgot the name: ask the SAME live AI once, narrowly, for a working name.
      try {
        const nameReasoning = resolveReasoningForModel(model, 'low');
        const nameRaw = await callOpenRouterChat(
          apiKey,
          model,
          nameReasoning,
          [
            {
              role: 'system',
              content:
                'Invent ONE crisp, domain-authentic 2-word working brand name for this project. Output ONLY minified JSON {"n":"<name>"}. Never generic (no "Think Hub", "Apex Hub", "Custom App").',
            },
            {
              role: 'user',
              content: `Project: ${(prevSpec.coreSummary || prevSpec.industry || userCorpusLower).slice(0, 300)}`,
            },
          ],
          1000,
          true,
          10000
        );
        aiNameCandidate = safeJsonParseObject<{ n?: string }>(nameRaw)?.n || '';
      } catch {
        aiNameCandidate = '';
      }
      if (!aiNameCandidate.trim()) {
        // Last resort when the AI call itself failed: build a working name from the AI's OWN saved industry label so the chat never loops on the name question
        const indWord = (parsed.ind || prevSpec.industry || '').split(/[^A-Za-z]+/).find((w) => w.length >= 4) || '';
        aiNameCandidate = indWord ? `${indWord} Hub` : '';
      }
    }
    const rawAiName = aiNameCandidate.trim();
    const rawAiLower = rawAiName.toLowerCase();
    const rawAiCompact = rawAiLower.replace(/\s+/g, '');
    const aiNameMentionedByUser =
      Boolean(rawAiName) &&
      (userCorpusLower.includes(rawAiLower) ||
        (rawAiCompact.length >= 3 && userCorpusCompact.includes(rawAiCompact)) ||
        Boolean(prevSpec.businessName && prevSpec.businessName.toLowerCase() === rawAiLower));

    const looksLikeSentence =
      /\b(obviously|they would|yes they|let me|thinking|i want|i need|we will|do that|see result|see rsult|no payment)\b/i.test(
        rawAiName
      ) || rawAiName.split(/\s+/).filter(Boolean).length > 5;

    const cleanSafeAiName =
      rawAiName &&
      !GENERIC_PLACEHOLDER_NAME_RE.test(rawAiName) &&
      !looksLikeSentence &&
      rawAiName.length >= 2 &&
      rawAiName.length <= 42
        ? rawAiName
        : '';

    const productLabel =
      projectType === 'mobile_app'
        ? 'mobile app'
        : projectType === 'website'
        ? 'website'
        : 'website and app';

    let finalReplies = cleanedReplies;
    const rawSuggestions = Array.isArray(parsed.q)
      ? parsed.q
      : Array.isArray(parsed.suggestedReplies)
      ? parsed.suggestedReplies
      : [];

    let nextPillars: ScopingPillars;
    let verifiedBrandName = '';
    let isReady = false;
    let readiness = prevReadiness;
    let suggestions: string[] = [];

    if (hasChecklistC) {
      if (stalling) {
        nextPillars = { ...prevPillars };
      } else {
        const aiC = parsed.c!;
        // Self-consistency: if the AI's own reply already moved on to access/payment questions about a substantive
        // domain message, its c.idea=false is a labeling slip, not a real stall.
        const aiMovedPastIdea =
          userMessage.trim().split(/\s+/).filter(Boolean).length >= 8 &&
          DOMAIN_OR_ACTION_WORD_RE.test(userMessage) &&
          (!prevPillars.idea || /pay inside|bank transfer|pay online|scratch pin|\bpins?\b|log ?in|access|school accounts?/i.test(
            finalReplies.join(' ')
          ));
        const idea = prevPillars.idea || Boolean(aiC.idea) || aiMovedPastIdea || forceIdea;
        const actions = idea && (prevPillars.actions || Boolean(aiC.actions) || (prevPillars.idea && aiMovedPastIdea));
        // Access can only be confirmed one turn AFTER actions was already confirmed (user must actually answer the access question)
        const aiAskedForName = /what name|name should appear|working name/i.test(finalReplies.join(' '));
        const userAnsweredAccess =
          /\b(?:pins?|scratch|pay|payment|paid|free|transfer|cash|card|subscription|no payment|online|accounts?|login|log in|school id)\b/i.test(
            userMessage
          );
        const access =
          actions &&
          (prevPillars.access ||
            (prevPillars.actions && (Boolean(aiC.access) || (aiAskedForName && userAnsweredAccess))));
        const prelimBrand =
          (cleanSafeAiName && aiNameMentionedByUser
            ? recoverExactBrandCasing(cleanSafeAiName, userMessagesDesc, '')
            : '') ||
          prevSpec.businessName ||
          '';
        const canAcceptInvented = access && prevPillars.access && (isAnsweringNamePrompt || isNoNameResponse) && Boolean(cleanSafeAiName);
        verifiedBrandName = prelimBrand || (canAcceptInvented ? cleanSafeAiName : '');
        const name = access && (prevPillars.name || Boolean(verifiedBrandName));
        nextPillars = { idea, actions, access, name };
      }

      if (!nextPillars.idea) {
        verifiedBrandName = '';
        isReady = false;
        readiness = 25;
        suggestions = rawSuggestions
          .filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
          .slice(0, 3);
        if (suggestions.length === 0) {
          suggestions =
            projectType === 'website'
              ? ['Sell products online', 'Take bookings', 'Share info & services']
              : ['Sell products online', 'Take bookings', 'Track orders or records'];
        }
        if (/pay inside|bank transfer|pay online|scratch pin|what name|name should appear|working name/i.test(finalReplies.join(' '))) {
          finalReplies = [
            'Take your time.',
            `Whenever you're ready, tell me in plain words what you want this ${productLabel} to help people do.`,
          ];
        }
      } else if (!nextPillars.actions) {
        verifiedBrandName = prevSpec.businessName || '';
        isReady = false;
        readiness = 48;
        suggestions = rawSuggestions
          .filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
          .slice(0, 3);
        if (/what name|name should appear|working name|take your time|whenever you'?re ready/i.test(finalReplies.join(' '))) {
          finalReplies = [`What is the main thing people or staff will do inside this ${productLabel}?`];
          suggestions = [];
        }
      } else if (!nextPillars.access) {
        verifiedBrandName = prevSpec.businessName || '';
        isReady = false;
        readiness = 70;
        suggestions = rawSuggestions
          .filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
          .slice(0, 3);
      } else if (!nextPillars.name) {
        verifiedBrandName = '';
        isReady = false;
        readiness = 88;
        suggestions = ["I don't have a name yet"];
        const nameQuestion = `What name should appear on this ${productLabel}?`;
        const firstBubble =
          finalReplies.length >= 2 && !/blueprint|brief recorded|what name|name should appear/i.test(finalReplies[0])
            ? finalReplies[0]
            : null;
        finalReplies = firstBubble ? [firstBubble, nameQuestion] : [nameQuestion];
      } else {
        isReady = true;
        readiness = 100;
        suggestions = [];
        if (/what name|name should appear/i.test(finalReplies.join(' ')) && (verifiedBrandName || prevSpec.businessName)) {
          finalReplies = [
            `We'll use ${verifiedBrandName || prevSpec.businessName} as a working name for now, and you can change it anytime.`,
            'Open your preview below to see how it comes together.',
          ];
        }
      }
    } else {
      // Backward-compatible path for legacy mocks/responses that omit checklist `c`
      const rawAiProgress = Number(parsed.p ?? parsed.readinessPercent);
      const hasValidAiProgress = Number.isFinite(rawAiProgress) && rawAiProgress > 0;
      const isHardStall =
        stalling &&
        (!hasValidAiProgress ||
          rawAiProgress > 40 ||
          Boolean(parsed.ok ?? parsed.isReadyForPreview) ||
          /thinking|hold on|wait|one sec|give me a/i.test(userMessage));

      if (isHardStall) {
        nextPillars = { ...prevPillars };
        verifiedBrandName = prevPillars.idea ? prevSpec.businessName || '' : '';
        isReady = false;
        readiness = prevReadiness;
        suggestions = rawSuggestions
          .filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
          .slice(0, 3);
        if (!nextPillars.idea && suggestions.length === 0) {
          suggestions =
            projectType === 'website'
              ? ['Sell products online', 'Take bookings', 'Share info & services']
              : ['Sell products online', 'Take bookings', 'Track orders or records'];
        }
        if (!nextPillars.idea && /pay inside|bank transfer|pay online|scratch pin|what name|name should appear|working name/i.test(finalReplies.join(' '))) {
          finalReplies = [
            'Take your time.',
            `Whenever you're ready, tell me in plain words what you want this ${productLabel} to help people do.`,
          ];
        }
      } else {
        const forceReady = userTurnNumber >= 8 && (prevPillars.idea || !stalling);
        const casedAiName =
          cleanSafeAiName && aiNameMentionedByUser
            ? recoverExactBrandCasing(cleanSafeAiName, userMessagesDesc, '')
            : (isNoNameResponse || isAnsweringNamePrompt || forceReady) && cleanSafeAiName
            ? cleanSafeAiName
            : '';
        verifiedBrandName = casedAiName || prevSpec.businessName || '';

        const userWordCount = userMessage.trim().split(/\s+/).filter(Boolean).length;
        const allowTurn1Ready = userTurnNumber > 1 || (userWordCount >= 10 && Boolean(verifiedBrandName));
        isReady = forceReady || (allowTurn1Ready && Boolean(parsed.ok ?? parsed.isReadyForPreview));

        if (canFinalizeName && isAnsweringNamePrompt && (verifiedBrandName || isNoNameResponse)) {
          isReady = true;
        }

        const boundedAiProgress = hasValidAiProgress
          ? Math.max(25, Math.min(92, Math.round(rawAiProgress)))
          : Math.min(88, Math.max(28, prevReadiness + 10));

        const suppressTurn1Chips = userTurnNumber === 1 && boundedAiProgress > 40;
        suggestions =
          isReady || suppressTurn1Chips
            ? []
            : rawSuggestions.filter((s): s is string => typeof s === 'string' && Boolean(s.trim())).slice(0, 3);

        if (isReady && !verifiedBrandName) {
          isReady = false;
          suggestions = ["I don't have a name yet"];
          const nameQuestion = `What name should appear on this ${productLabel}?`;
          const firstBubble =
            finalReplies.length >= 2 && !/blueprint|brief recorded|what name|name should appear/i.test(finalReplies[0])
              ? finalReplies[0]
              : null;
          finalReplies = firstBubble ? [firstBubble, nameQuestion] : [nameQuestion];
        }

        readiness = isReady ? 100 : boundedAiProgress;
        nextPillars = isReady
          ? { idea: true, actions: true, access: true, name: true }
          : {
              idea: prevPillars.idea || readiness >= 45,
              actions: prevPillars.actions || readiness >= 68,
              access: prevPillars.access || readiness >= 85,
              name: false,
            };
      }
    }

    const defaultPlatforms =
      projectType === 'mobile_app'
        ? 'Android & iOS Phones'
        : projectType === 'website'
        ? 'Mobile-First Web Platform'
        : 'Mobile App & Web Portal';

    const aiPatch: Partial<ExtractedSpec> = parsed.extractedSpec
      ? {
          ...parsed.extractedSpec,
          businessName: verifiedBrandName,
          projectTitle: parsed.extractedSpec.projectTitle || verifiedBrandName || prevSpec.projectTitle,
          scopingPillars: nextPillars,
          scopingSource: 'ai' as const,
        }
      : {
          businessName: verifiedBrandName,
          projectTitle: verifiedBrandName || prevSpec.projectTitle || '',
          industry: nextPillars.idea
            ? parsed.ind?.trim() || prevSpec.industry || 'Custom Software'
            : prevSpec.industry || 'Custom Software',
          coreSummary: nextPillars.idea
            ? parsed.s?.trim() || prevSpec.coreSummary || ''
            : prevSpec.coreSummary || '',
          platforms: nextPillars.idea
            ? parsed.plt?.trim() || prevSpec.platforms || defaultPlatforms
            : prevSpec.platforms || defaultPlatforms,
          keyModules: nextPillars.idea
            ? Array.isArray(parsed.m) && parsed.m.length > 0
              ? parsed.m.filter((x): x is string => typeof x === 'string' && Boolean(x.trim())).slice(0, 6)
              : prevSpec.keyModules
            : [],
          scopeAssuranceBadge:
            prevSpec.scopeAssuranceBadge || 'Full Custom Modules & Admin Controls Included',
          nigerianOperationalNotes: prevSpec.nigerianOperationalNotes || [],
          scopingPillars: nextPillars,
          scopingSource: 'ai' as const,
        };

    const merged = mergeSpec(prevSpec, aiPatch, projectType);

    return {
      reply: finalReplies.join('\n\n'),
      replies: finalReplies,
      suggestedReplies: suggestions,
      readinessPercent: readiness,
      isReadyForPreview: isReady,
      extractedSpec: merged,
      usedFallback: false,
      engineSource: 'openrouter',
    };
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'runScopingTurn fell back deterministically',
        error: err instanceof Error ? err.message : String(err),
      })
    );
    const fallbackTurn = runInstantScopingTurn({
      userMessage,
      history,
      projectType,
      prevSpec,
      visitorCountry,
      forceFinalizeNameOnly: Boolean(isAnsweringNamePrompt && (prevPillars.access || prevReadiness >= 80)),
      trustPrevPillars: prevSpec.scopingSource === 'ai',
    });
    const preservedSummary =
      prevSpec.coreSummary && prevSpec.coreSummary.trim().length > fallbackTurn.extractedSpec.coreSummary.trim().length
        ? prevSpec.coreSummary.trim()
        : fallbackTurn.extractedSpec.coreSummary;
    const preservedModules =
      prevSpec.keyModules && prevSpec.keyModules.length >= 3
        ? Array.from(new Set([...prevSpec.keyModules, ...fallbackTurn.extractedSpec.keyModules])).slice(0, 6)
        : fallbackTurn.extractedSpec.keyModules;
    return {
      ...fallbackTurn,
      extractedSpec: {
        ...fallbackTurn.extractedSpec,
        coreSummary: preservedSummary,
        keyModules: preservedModules,
        ...(prevSpec.scopingSource === 'ai' ? { scopingSource: 'ai' as const } : {}),
      },
      engineSource: 'fallback',
    };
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

function cleanText(input: unknown, fallback = ''): string {
  const cleaned = typeof input === 'string' ? input.replace(/\s+/g, ' ').trim() : '';
  return cleaned || fallback;
}

export function buildFallbackPreviewBlueprint(
  spec: ExtractedSpec,
  projectType: ProjectType,
  history: ScopingMessageRow[] = []
): PreviewBlueprint {
  return buildInstantBlueprint({ spec, projectType, history });
}

function normalizeBlueprintArchitecture(
  candidate: Partial<BlueprintArchitecture> | undefined | null,
  fallback: BlueprintArchitecture
): BlueprintArchitecture {
  if (!candidate || typeof candidate !== 'object') return fallback;

  const pillars: BlueprintPillar[] =
    Array.isArray(candidate.pillars) && candidate.pillars.length >= 2
      ? candidate.pillars.slice(0, 3).map((p, idx) => ({
          title: cleanText(p?.title, fallback.pillars[idx]?.title || 'Key Feature'),
          subtitle: cleanText(p?.subtitle, fallback.pillars[idx]?.subtitle || 'Custom Built'),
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
          .map((s) => cleanText(s))
      : fallback.sidebarItems;

  const heroTags =
    Array.isArray(candidate.heroTags) && candidate.heroTags.length >= 2
      ? candidate.heroTags
          .filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
          .slice(0, 3)
          .map((s) => cleanText(s))
      : fallback.heroTags;

  const modeTabs =
    Array.isArray(candidate.modeTabs) && candidate.modeTabs.length >= 2
      ? candidate.modeTabs
          .filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
          .slice(0, 4)
          .map((s) => cleanText(s))
      : fallback.modeTabs;

  const subFilters =
    Array.isArray(candidate.subFilters) && candidate.subFilters.length > 0
      ? candidate.subFilters
          .filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
          .slice(0, 3)
          .map((s) => cleanText(s))
      : fallback.subFilters;

  const tiles: BlueprintTile[] =
    Array.isArray(candidate.tiles) && candidate.tiles.length >= 2
      ? candidate.tiles.slice(0, 4).map((t, idx) => {
          const fb = fallback.tiles[idx % fallback.tiles.length];
          return {
            title: cleanText(t?.title, fb.title),
            subtitle: t?.subtitle ? cleanText(t.subtitle) : fb.subtitle,
            priceOrMeta: t?.priceOrMeta ? cleanText(t.priceOrMeta) : fb.priceOrMeta,
            badge: t?.badge ? cleanText(t.badge) : fb.badge,
            icon: clampIcon(t?.icon, fb.icon),
            actionLabel: t?.actionLabel ? cleanText(t.actionLabel) : fb.actionLabel,
          };
        })
      : fallback.tiles;

  const ms = candidate.mobileScreen;
  const mobileScreen =
    ms && typeof ms === 'object' && Array.isArray(ms.rows) && ms.rows.length >= 2
      ? {
          title: cleanText(ms.title, fallback.mobileScreen.title),
          statusLeft: cleanText(ms.statusLeft, fallback.mobileScreen.statusLeft),
          statusRight: cleanText(ms.statusRight, fallback.mobileScreen.statusRight),
          headline: cleanText(ms.headline, fallback.mobileScreen.headline),
          rows: ms.rows.slice(0, 4).map((r, idx) => ({
            label: cleanText(r?.label, `Step ${idx + 1}`),
            value: r?.value ? cleanText(r.value) : undefined,
            active: Boolean(r?.active),
          })),
          footerStatus: cleanText(ms.footerStatus, fallback.mobileScreen.footerStatus),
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
                  .map((it) => cleanText(it))
              : fb.items;
          return {
            title: cleanText(c?.title, fb.title),
            description: cleanText(c?.description, fb.description),
            kind,
            accent,
            items: items.length > 0 ? items : fb.items,
          };
        })
      : fallback.systemCards;

  return {
    archetype: clampArchetype(candidate.archetype, fallback.archetype),
    palette: clampPalette(candidate.palette, fallback.palette),
    brandSubtitle: cleanText(candidate.brandSubtitle, fallback.brandSubtitle),
    blueprintTag: cleanText(candidate.blueprintTag, fallback.blueprintTag),
    domainOrWindowTitle: cleanText(candidate.domainOrWindowTitle, fallback.domainOrWindowTitle),
    pillars,
    sidebarItems,
    topActionLabel: cleanText(candidate.topActionLabel, fallback.topActionLabel),
    heroHeadline: cleanText(candidate.heroHeadline, fallback.heroHeadline),
    heroTags,
    modeLabel: cleanText(candidate.modeLabel, fallback.modeLabel),
    modeTabs,
    subFilters,
    tiles,
    primaryCtaLabel: cleanText(candidate.primaryCtaLabel, fallback.primaryCtaLabel),
    mobileScreen,
    systemCards,
  };
}

function normalizePreviewBlueprint(
  candidate: Partial<PreviewBlueprint> | null,
  spec: ExtractedSpec,
  projectType: ProjectType,
  history: ScopingMessageRow[] = []
): PreviewBlueprint {
  const fallback = buildInstantBlueprint({ spec, projectType, history });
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
    brandName: cleanText(candidate.brandName, fallback.brandName),
    tagline: cleanText(candidate.tagline, fallback.tagline),
    accentColor: derivedAccent,
    surfaceTheme: 'light',
    statusBadge: cleanText(candidate.statusBadge, fallback.statusBadge),
    scopeGuarantee: cleanText(candidate.scopeGuarantee, fallback.scopeGuarantee),
    heroMetric: {
      label: cleanText(candidate.heroMetric?.label, architecture.pillars[0]?.title || fallback.heroMetric.label),
      value: cleanText(candidate.heroMetric?.value, architecture.tiles[0]?.priceOrMeta || fallback.heroMetric.value),
      delta: cleanText(candidate.heroMetric?.delta, architecture.pillars[0]?.subtitle || fallback.heroMetric.delta),
    },
    quickStats,
    views: derivedViews,
    primaryActionLabel: 'Proceed to Development',
    architecture,
  };
}

// 100% STATIC cacheable creative overlay prompt (~330 tokens)
// instantEngine supplies the rock-solid structural skeleton (archetype, blueprintTag,
// domainOrWindowTitle, 360px bottom nav <=11 chars, and exact Payment/NoPayment systemCards[1]).
// AI tailors palette, tagline, pillars, hero, 4 custom tiles, 4 live mobile rows, and systemCards[0 & 2].
const LEAN_BLUEPRINT_SYSTEM = `Senior Architect at Aliax Services. Return ONLY valid minified JSON customizing wireframe copy for the client's exact idea.
Rules:
- Plain everyday English, NO HTML tags, NO markdown, NO old dates (use Today/Tomorrow/Fri), NO brochure fluff ("Experience the Art of").
- Use cur= (₦ NG, £ GB, $ US/INTL, GH₵ GH, KSh KE) and match local terms to mkt=. NEVER invent ₦5,000 or ₦ 5,000 in rows unless user stated 5000.
- Palette by domain: navy_gold(finance/coop/corporate/legal), forest_emerald(health/clinic/agro/estate/security), orange_charcoal(food/logistics/dispatch/retail), royal_amber(fashion/tailoring/school/church/events), crimson_slate(emergency/alerts).
- Tiles MUST be 4 concrete items, services, routes, or subjects specific to the idea (never "Support" or "Offline Access"). "a" MUST be a real 1-2w action verb (Open|Book|Verify|Track|Apply), never "1w" or currency. "p" MUST be a short price in cur= or stat ("30 Mins", "Open").
- Rows MUST be realistic live activity status entries (never "Phone Number", "Links", or "080 XXX").
- If payment=no_payment: NEVER use currency symbols (₦/£/$), Paystack, Stripe, transfer, or payment anywhere; use "Open", "Daily", "Live", "Free".
- If payment=bank_transfer: NEVER mention Paystack or Stripe.
- Allowed icon "i": phone,bag,tv,shoe,book,calc,flask,chart,calendar,wallet,shield,truck,home,heart,users,file,cart,grid,check,bolt,building,globe.
Exact JSON keys:
{"pal":"navy_gold|orange_charcoal|forest_emerald|royal_amber|crimson_slate","tag":"4-7w plain tagline","sub":"UPPERCASE 3-4W","hero":"6-9w bold plain headline","tags":["t1","t2","t3"],"pil":[{"t":"2-3w","s":"3-5w"}],"sec":"2-3w label","tabs":["t1","t2","t3"],"cta":"2-3w button","tiles":[{"t":"2-3w item","s":"3-5w detail","p":"price or stat","b":"1-2W","i":"icon","a":"1-2w verb e.g. Open|Book|Verify|Track|Apply"}],"mh":"2-4w mobile headline","rows":[{"l":"2-3w label","v":"2-3w value"}],"sc":[{"t":"UPPERCASE 2-4W","d":"6-10w","items":["Approve","Hold"]}]}
If client_change is provided, apply every requested change while keeping the rest accurate. Exact counts: 3 tags, 3 pil, 3 tabs, 4 tiles, 4 rows, 2 sc (sc[0] approval/access gate with 2 button labels e.g. ["Approve","Hold"]; sc[1] records/alerts with 2-3 labels e.g. ["Entry History","WhatsApp Alert"]).`;

interface LeanBlueprintOverlay {
  pal?: string;
  tag?: string;
  sub?: string;
  hero?: string;
  tags?: string[];
  pil?: Array<{ t?: string; s?: string }>;
  sec?: string;
  tabs?: string[];
  cta?: string;
  tiles?: Array<{ t?: string; s?: string; p?: string; b?: string; i?: string; a?: string }>;
  mh?: string;
  rows?: Array<{ l?: string; v?: string }>;
  sc?: Array<{ t?: string; d?: string; items?: string[]; i?: string[] }>;
}

function stripTagsClean(raw: unknown, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  return cleaned || fallback;
}

function violatesPaymentRule(text: string, paymentPref: string): boolean {
  if (paymentPref === 'no_payment') {
    return /paystack|stripe|m-?pesa|momo|payment|transfer|₦|£|\$|gh₵|ksh|receipt/i.test(text);
  }
  if (paymentPref === 'bank_transfer' || paymentPref === 'pins_only') {
    return /paystack|stripe/i.test(text);
  }
  return false;
}

function isBrochureFluff(text: string): boolean {
  return /\bexperience the art of\b/i.test(text);
}

function isFunnelFeeLeak(text: string, userMentioned5000: boolean): boolean {
  return !userMentioned5000 && /₦\s*5[,\s]?000/i.test(text);
}

function isJunkActionLabel(label: string): boolean {
  return label.length < 2 || /^(\d+w?|₦|\$|£|live|daily|open\s*1)$/i.test(label);
}

function isPlaceholderRow(label: string, value: string): boolean {
  const combined = `${label} ${value}`.toLowerCase();
  return /\b(?:phone\s+number|080\s*x{3,}|x{3,}|example\.com|^links?$|^social$)\b/i.test(combined);
}

function toTitleCaseTag(tag: string): string {
  return tag.replace(/\b([a-z])/g, (_, ch: string) => ch.toUpperCase());
}

function applyLeanBlueprintOverlay(
  overlay: LeanBlueprintOverlay,
  baseBlueprint: PreviewBlueprint,
  paymentPref: string,
  explicitPalette: BlueprintPaletteId | null,
  userMentioned5000 = false,
  allowOverlayPalette = false
): PreviewBlueprint {
  const baseArch = baseBlueprint.architecture!;

  const resolvedPalette =
    explicitPalette ||
    (allowOverlayPalette && overlay.pal ? clampPalette(overlay.pal, baseArch.palette) : baseArch.palette);
  const rawTagline = stripTagsClean(overlay.tag, baseBlueprint.tagline);
  const safeTagline =
    overlay.tag &&
    !violatesPaymentRule(rawTagline, paymentPref) &&
    !isBrochureFluff(rawTagline) &&
    !isFunnelFeeLeak(rawTagline, userMentioned5000)
      ? rawTagline
      : baseBlueprint.tagline;
  const safeSub = stripTagsClean(overlay.sub, baseArch.brandSubtitle).toUpperCase();
  const rawHero = stripTagsClean(overlay.hero, baseArch.heroHeadline);
  const safeHero =
    overlay.hero &&
    !violatesPaymentRule(rawHero, paymentPref) &&
    !isBrochureFluff(rawHero) &&
    !isFunnelFeeLeak(rawHero, userMentioned5000)
      ? rawHero
      : baseArch.heroHeadline;

  const safeTags =
    Array.isArray(overlay.tags) && overlay.tags.length >= 2
      ? overlay.tags
          .map((t) => stripTagsClean(t))
          .filter((t) => t && !violatesPaymentRule(t, paymentPref))
          .map(toTitleCaseTag)
          .slice(0, 3)
      : baseArch.heroTags;

  const safePillars: BlueprintPillar[] =
    Array.isArray(overlay.pil) && overlay.pil.length >= 2
      ? baseArch.pillars.map((fb, idx) => {
          const cand = overlay.pil?.[idx];
          const title = stripTagsClean(cand?.t, fb.title);
          const subtitle = stripTagsClean(cand?.s, fb.subtitle);
          if (
            !cand?.t ||
            violatesPaymentRule(`${title} ${subtitle}`, paymentPref) ||
            isBrochureFluff(`${title} ${subtitle}`)
          ) {
            return fb;
          }
          return {
            title,
            subtitle,
            tone: fb.tone,
          };
        })
      : baseArch.pillars;

  const safeSec = stripTagsClean(overlay.sec, baseArch.modeLabel);
  const safeTabs =
    Array.isArray(overlay.tabs) && overlay.tabs.length >= 2
      ? overlay.tabs
          .map((t) => stripTagsClean(t))
          .filter((t) => t && !violatesPaymentRule(t, paymentPref))
          .slice(0, 4)
      : baseArch.modeTabs;

  const safeCta =
    overlay.cta && !violatesPaymentRule(overlay.cta, paymentPref)
      ? stripTagsClean(overlay.cta, baseArch.primaryCtaLabel)
      : baseArch.primaryCtaLabel;

  const safeTiles: BlueprintTile[] =
    Array.isArray(overlay.tiles) && overlay.tiles.length >= 2
      ? overlay.tiles.slice(0, 4).map((t, idx) => {
          const fb = baseArch.tiles[idx % baseArch.tiles.length];
          const title = stripTagsClean(t?.t, fb.title);
          const subtitle = stripTagsClean(t?.s, fb.subtitle || '');
          const rawPrice = stripTagsClean(t?.p, fb.priceOrMeta || '');
          const priceOrMeta =
            paymentPref === 'pins_only' && /₦|£|\$|gh₵|ksh/i.test(rawPrice)
              ? 'PIN Access'
              : violatesPaymentRule(rawPrice, paymentPref) || isFunnelFeeLeak(rawPrice, userMentioned5000)
              ? 'Open'
              : rawPrice;
          const badge = stripTagsClean(t?.b, fb.badge || 'LIVE').toUpperCase();
          const rawAction = stripTagsClean(t?.a, fb.actionLabel || 'Open');
          const actionLabel = isJunkActionLabel(rawAction) ? fb.actionLabel || 'Open' : rawAction;
          if (
            violatesPaymentRule(`${title} ${subtitle}`, paymentPref) ||
            isFunnelFeeLeak(`${title} ${subtitle}`, userMentioned5000)
          ) {
            return fb;
          }
          return {
            title,
            subtitle,
            priceOrMeta,
            badge,
            icon: clampIcon(t?.i, fb.icon),
            actionLabel,
          };
        })
      : baseArch.tiles;

  const safeMobHead =
    overlay.mh && !violatesPaymentRule(overlay.mh, paymentPref)
      ? stripTagsClean(overlay.mh, baseArch.mobileScreen.headline)
      : baseArch.mobileScreen.headline;

  const safeRows =
    Array.isArray(overlay.rows) && overlay.rows.length >= 2
      ? overlay.rows.slice(0, 4).map((r, idx) => {
          const fb = baseArch.mobileScreen.rows[idx % baseArch.mobileScreen.rows.length];
          const label = stripTagsClean(r?.l, fb.label);
          const value = stripTagsClean(r?.v, fb.value || '');
          if (
            violatesPaymentRule(`${label} ${value}`, paymentPref) ||
            isFunnelFeeLeak(`${label} ${value}`, userMentioned5000) ||
            isPlaceholderRow(label, value)
          ) {
            return fb;
          }
          return {
            label,
            value,
            active: idx === 0,
          };
        })
      : baseArch.mobileScreen.rows;

  const ICON_KEY_RE = /^(users|check|file|chart|shield|book|bell|lock|wallet|truck|history|user|calendar|globe|bolt)$/i;
  const mergeSystemCard = (
    cand: { t?: string; d?: string; items?: string[]; i?: string[] } | undefined,
    fb: BlueprintSystemCard
  ): BlueprintSystemCard => {
    if (!cand || typeof cand !== 'object') return fb;
    const title = stripTagsClean(cand.t, fb.title).toUpperCase();
    const description = stripTagsClean(cand.d, fb.description);
    const rawItems = Array.isArray(cand.items) ? cand.items : Array.isArray(cand.i) ? cand.i : [];
    const cleanedItems = rawItems
      .map((it) => stripTagsClean(it))
      .filter((it) => it && !violatesPaymentRule(it, paymentPref))
      .slice(0, 4);
    const hasIconKeyLeak = cleanedItems.some((it) => ICON_KEY_RE.test(it));
    const items = cleanedItems.length > 0 && !hasIconKeyLeak ? cleanedItems : fb.items;
    if (
      !cand.t ||
      violatesPaymentRule(`${title} ${description}`, paymentPref) ||
      isBrochureFluff(`${title} ${description}`)
    ) {
      return fb;
    }
    return {
      ...fb,
      title,
      description,
      items,
    };
  };

  // Preserve systemCards[1] (payment/no_payment) from instantEngine so payment rules remain 100% leak-proof
  const safeSystemCards: BlueprintSystemCard[] =
    Array.isArray(overlay.sc) && overlay.sc.length >= 1 && baseArch.systemCards.length >= 3
      ? [
          mergeSystemCard(overlay.sc[0], baseArch.systemCards[0]),
          baseArch.systemCards[1],
          mergeSystemCard(overlay.sc[1], baseArch.systemCards[2]),
        ]
      : baseArch.systemCards;

  const mergedArch: BlueprintArchitecture = {
    ...baseArch,
    palette: resolvedPalette,
    brandSubtitle: safeSub,
    pillars: safePillars,
    heroHeadline: safeHero,
    heroTags: safeTags.length >= 2 ? safeTags : baseArch.heroTags,
    modeLabel: safeSec,
    modeTabs: safeTabs.length >= 2 ? safeTabs : baseArch.modeTabs,
    tiles: safeTiles,
    primaryCtaLabel: safeCta,
    mobileScreen: {
      ...baseArch.mobileScreen,
      headline: safeMobHead,
      rows: safeRows,
    },
    systemCards: safeSystemCards,
  };

  const derivedAccent: PreviewBlueprint['accentColor'] =
    resolvedPalette === 'navy_gold' || resolvedPalette === 'royal_amber'
      ? 'blue'
      : resolvedPalette === 'orange_charcoal'
      ? 'amber'
      : resolvedPalette === 'crimson_slate'
      ? 'rose'
      : 'emerald';

  return {
    ...baseBlueprint,
    tagline: safeTagline,
    accentColor: derivedAccent,
    heroMetric: {
      ...baseBlueprint.heroMetric,
      label: safePillars[0]?.title || baseBlueprint.heroMetric.label,
      value: safeTiles[0]?.priceOrMeta || baseBlueprint.heroMetric.value,
      delta: safePillars[0]?.subtitle || baseBlueprint.heroMetric.delta,
    },
    architecture: mergedArch,
    views: [
      {
        id: 'main',
        label: mergedArch.modeTabs[0] || 'Main View',
        headline: mergedArch.modeLabel,
        description: mergedArch.heroHeadline,
        items: mergedArch.tiles.slice(0, 3).map((t) => ({
          title: t.title,
          subtitle: t.subtitle || t.priceOrMeta || 'Included',
          badge: t.badge || t.priceOrMeta || 'Live',
          actionLabel: t.actionLabel || 'Open',
        })),
      },
      ...(baseBlueprint.views.slice(1) || []),
    ],
  };
}

export async function generateFrontPreview(params: {
  apiKey?: string;
  config: PlatformConfigRow;
  projectType: ProjectType;
  history: ScopingMessageRow[];
  spec: ExtractedSpec;
  existingBlueprint?: PreviewBlueprint | null;
  visitorCountry?: string;
}): Promise<{ html: string; blueprint: PreviewBlueprint; usedFallback: boolean }> {
  const { apiKey, config, projectType, history, spec, existingBlueprint = null, visitorCountry = 'NG' } = params;
  const baseBlueprint = buildInstantBlueprint({ spec, projectType, history, visitorCountry });

  if (config.ai_mode === 'instant_only' || !apiKey || !apiKey.trim()) {
    return { html: JSON.stringify(baseBlueprint), blueprint: baseBlueprint, usedFallback: true };
  }

  const signals = extractClientSignals(history, '', spec, projectType);
  const market = resolveTargetMarket(visitorCountry, history);
  const currentPal = existingBlueprint?.architecture?.palette || baseBlueprint.architecture?.palette || 'forest_emerald';
  const explicitPalette = detectPreferredPalette(history, currentPal);

  const conciseIdea = [
    signals.coreIdea,
    spec.coreSummary && spec.coreSummary !== signals.coreIdea ? spec.coreSummary : '',
  ]
    .filter(Boolean)
    .join(' | ')
    .slice(0, 360);

  // Ultra-lean incremental context when updating an existing blueprint (~55 tokens, zero prompt bloat!)
  const latestUserNote = [...history]
    .reverse()
    .find((m) => m.role === 'user' && !OPENING_PRESET_MESSAGES.has(m.content.trim()))
    ?.content.trim()
    .slice(0, 240);

  const updateLines =
    existingBlueprint?.architecture && latestUserNote
      ? `\ncurrent: pal=${existingBlueprint.architecture.palette}|hero="${existingBlueprint.architecture.heroHeadline.slice(0, 70)}"|tiles=${existingBlueprint.architecture.tiles.map((t) => t.title).join(', ')}\nclient_change: ${latestUserNote}`
      : '';

  const moduleHint =
    Array.isArray(spec.keyModules) && spec.keyModules.length > 0
      ? `\nmodules: ${spec.keyModules.slice(0, 5).join(', ')}`
      : '';

  const compactUserPrompt = `type=${projectType}|brand=${baseBlueprint.brandName}|geo=${visitorCountry}|mkt=${market.code}|cur=${market.currencySymbol}|city=${signals.city || market.label}|payment=${signals.paymentPref}
idea: ${conciseIdea || spec.industry || baseBlueprint.tagline}${moduleHint}${updateLines}`;

  const model = config.preview_model || 'openai/gpt-oss-20b';
  const reasoning = resolveReasoningForModel(model, 'off');
  const blueprintMaxTokens = /gpt-oss|gemini-3\.[678]-flash/i.test(model) ? 3000 : 1800;

  try {
    let raw = '';
    try {
      raw = await callOpenRouterChat(
        apiKey,
        model,
        reasoning,
        [
          { role: 'system', content: LEAN_BLUEPRINT_SYSTEM },
          { role: 'user', content: compactUserPrompt },
        ],
        blueprintMaxTokens,
        true,
        18000
      );
    } catch (firstErr) {
      if (isAbortOrHardFailure(firstErr)) throw firstErr;
      raw = await callOpenRouterChat(
        apiKey,
        model,
        reasoning,
        [
          { role: 'system', content: LEAN_BLUEPRINT_SYSTEM },
          { role: 'user', content: compactUserPrompt },
        ],
        blueprintMaxTokens,
        false,
        12000
      );
    }

    const parsed = safeJsonParseObject<LeanBlueprintOverlay & Partial<PreviewBlueprint>>(raw);
    if (!parsed) {
      return { html: JSON.stringify(baseBlueprint), blueprint: baseBlueprint, usedFallback: true };
    }

    // Support both our new ultra-lean 9-field overlay AND legacy full PreviewBlueprint JSON
    const isLegacyFullBlueprint =
      (parsed.architecture && typeof parsed.architecture === 'object') ||
      (Array.isArray(parsed.views) && parsed.views.length >= 2);
    const userMentioned5000 = /5[,\s]?000/.test(
      [...history.filter((m) => m.role === 'user').map((m) => m.content), spec.coreSummary].join(' ')
    );
    const allowOverlayPalette = Boolean(
      explicitPalette || existingBlueprint || signals.domain === 'universal_custom'
    );
    const blueprint = isLegacyFullBlueprint
      ? normalizePreviewBlueprint(parsed, spec, projectType, history)
      : applyLeanBlueprintOverlay(
          parsed,
          baseBlueprint,
          signals.paymentPref,
          explicitPalette,
          userMentioned5000,
          allowOverlayPalette
        );

    return {
      html: JSON.stringify(blueprint),
      blueprint,
      usedFallback: false,
    };
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'generateFrontPreview fell back deterministically',
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return { html: JSON.stringify(baseBlueprint), blueprint: baseBlueprint, usedFallback: true };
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

  const model =
    config.preview_model && !/flash-lite|gpt-oss/i.test(config.preview_model)
      ? config.preview_model
      : 'google/gemini-3.8-flash';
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
      16384,
      false,
      60000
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