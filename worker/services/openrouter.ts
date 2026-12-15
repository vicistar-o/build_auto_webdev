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
import { buildInstantBlueprint, runInstantScopingTurn } from './instantEngine';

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

  if (config.ai_mode === 'instant_only' || !apiKey || !apiKey.trim()) {
    return runInstantScopingTurn({ userMessage, history, projectType, prevSpec });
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
      rawContent = await callOpenRouterChat(apiKey, model, 'low', chatMessages, undefined, true);
    } catch {
      rawContent = await callOpenRouterChat(apiKey, model, 'low', chatMessages, undefined, false);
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
      const instant = runInstantScopingTurn({ userMessage, history, projectType, prevSpec: merged });
      merged.businessName = instant.extractedSpec.businessName;
      merged.projectTitle = instant.extractedSpec.projectTitle;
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
    return runInstantScopingTurn({ userMessage, history, projectType, prevSpec });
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

export async function generateFrontPreview(params: {
  apiKey?: string;
  config: PlatformConfigRow;
  projectType: ProjectType;
  history: ScopingMessageRow[];
  spec: ExtractedSpec;
}): Promise<{ html: string; blueprint: PreviewBlueprint; usedFallback: boolean }> {
  const { apiKey, config, projectType, history, spec } = params;
  const projectTitle = spec.businessName || spec.projectTitle || 'Custom System';

  if (config.ai_mode === 'instant_only' || !apiKey || !apiKey.trim()) {
    const blueprint = buildInstantBlueprint({ spec, projectType, history });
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
      { "title": "UPPERCASE MODULE 1", "description": "1 short sentence under 14 words", "kind": "approve_reject | action_button | dual_tiles | checklist", "accent": "primary", "items": ["Approve", "Reject"] },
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
      raw = await callOpenRouterChat(
        apiKey,
        model,
        'low',
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        undefined,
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
        undefined,
        false
      );
    }

    const parsed = safeJsonParseObject<Partial<PreviewBlueprint>>(raw);
    const blueprint = normalizePreviewBlueprint(parsed, spec, projectType, history);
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
    const blueprint = buildInstantBlueprint({ spec, projectType, history });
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
      false,
      45000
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
