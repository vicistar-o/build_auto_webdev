import {
  ensureMaxVisitedStepCleanup,
  findSessionByIdOrSlug,
  getPlatformConfig,
  getSessionMessages,
  parseExtractedSpec,
  parsePreviewBlueprint,
  serializeSessionForClient,
  toPublicConfig,
  withAutoInit,
} from './db';
import { formatMoney, getLocalizedStage4Pricing } from '../src/lib/stage4Pricing';
import {
  formatPhoneDisplay,
  isValidInternationalOrNgPhone,
  normalizePhoneForMarket,
} from '../src/lib/phoneUtils';
import {
  buildCustomerEmail,
  buildKorapayReference,
  sanitizeKorapayText,
  verifyKorapayWebhookSignature,
} from './services/korapay';
import { sendTelegramAlert } from './services/notifications';
import {
  generateConfidentialAuditSummary,
  generateFrontPreview,
  generateStage1WorkingPrototype,
  runScopingTurn,
} from './services/openrouter';
import {
  generateSecureRefCode,
  generateUniqueId,
  slugifyProject,
  timingSafeEqualStrings,
} from './services/security';
import type {
  AdminFlag,
  AppEnv,
  ExitInquiryRow,
  FunnelDropoffStep,
  NotifMethod,
  OwnershipMode,
  PaymentTransactionRow,
  ProjectSessionRow,
  ProjectType,
  SessionForensicSummary,
  TelemetryEventDTO,
  TelemetryEventRow,
  WorkerExecutionContext,
  WorkerHandler,
} from './types';

const FUNNEL_STEP_RANK: Record<string, number> = {
  entry: 1,
  scoping: 2,
  preview_ready: 3,
  ownership_setup: 4,
  workspace_entry: 5,
  workspace_verifying: 6,
  workspace_confirm: 7,
  notif_select: 8,
  notif_input: 9,
  notif_confirm: 10,
  launch_timeline: 11,
  budget_select: 12,
  final_commitment: 13,
  paid: 14,
  paid_kickoff: 14,
};

const VALID_ADMIN_FLAGS = new Set<AdminFlag>([
  '',
  'vip',
  'follow_up',
  'contacted',
  'flagged',
  'closed',
]);

function jsonResponse(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function errorResponse(message: string, status = 400): Response {
  return Response.json({ error: message }, { status });
}

async function readJsonBody<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new Error('Invalid JSON payload');
  }
}

async function isAdminAuthorized(request: Request, env: AppEnv): Promise<boolean> {
  const url = new URL(request.url);
  const provided =
    request.headers.get('x-admin-passcode') || url.searchParams.get('passcode') || '';
  const expected = (env.ADMIN_PASSCODE || 'aliax-admin-2026').trim();
  if (!provided || !expected) return false;
  return timingSafeEqualStrings(provided.trim(), expected);
}

function normalizeWaPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('234') && digits.length >= 12) return digits;
  if (digits.startsWith('0') && digits.length === 11) return `234${digits.slice(1)}`;
  if (digits.length === 10) return `234${digits}`;
  return digits;
}

export default {
  async fetch(request: Request, env: AppEnv, ctx: WorkerExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();

    if (!path.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    try {
      // 1. Health check
      if (path === '/api/health' && method === 'GET') {
        const config = await getPlatformConfig(env.DB);
        return jsonResponse({
          ok: true,
          company: config.company_name,
          cac: config.cac_number,
          hasOpenRouterKey: Boolean((env.OPENROUTER_API_KEY || '').trim()),
          hasKorapayKeys: Boolean(
            (env.KORAPAY_SECRET_KEY || '').trim() &&
              (config.korapay_public_key || env.KORAPAY_PUBLIC_KEY || '').trim()
          ),
        });
      }

      // 2. Public config
      if (path === '/api/config' && method === 'GET') {
        const config = await getPlatformConfig(env.DB);
        return jsonResponse({ config: toPublicConfig(config, env) });
      }

      // 3. Create new project scoping session
      if (path === '/api/sessions' && method === 'POST') {
        const body = await readJsonBody<{
          projectType?: ProjectType;
          sectorHint?: string;
          visitorId?: string;
          deviceSummary?: string;
          referrerSource?: string;
        }>(request);
        const projectType: ProjectType =
          body.projectType === 'mobile_app' ||
          body.projectType === 'website' ||
          body.projectType === 'both'
            ? body.projectType
            : 'mobile_app';

        const config = await getPlatformConfig(env.DB);
        const id = generateUniqueId();
        const refCode = generateSecureRefCode();
        const slug = slugifyProject(body.sectorHint || projectType, refCode);
        const sectorHint = (body.sectorHint || '').trim().slice(0, 120);
        const visitorId = (body.visitorId || '').trim().slice(0, 120);
        const deviceSummary = (body.deviceSummary || '').trim().slice(0, 200);
        const referrerSource = (body.referrerSource || '').trim().slice(0, 200);
        const cfCountry = (
          (request as Request & { cf?: { country?: string } }).cf?.country ||
          request.headers.get('cf-ipcountry') ||
          'NG'
        )
          .trim()
          .toUpperCase()
          .replace(/[^A-Z]/g, '')
          .slice(0, 2) || 'NG';

        const defaultTitle =
          projectType === 'mobile_app'
            ? 'Custom Mobile App'
            : projectType === 'website'
            ? 'Custom Business Website'
            : 'Website & Mobile App Platform';

        const selectionUserBubble =
          projectType === 'mobile_app'
            ? 'I want to build a Mobile App'
            : projectType === 'website'
            ? 'I want to build a Website'
            : 'I want Both (Website + Mobile App)';

        const promptGreeting =
          projectType === 'mobile_app'
            ? 'What is this mobile app for?'
            : projectType === 'website'
            ? 'What is this website for?'
            : 'What are you building?';

        const pricing = getLocalizedStage4Pricing(cfCountry, config.commitment_fee);

        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO project_sessions (
              id, reference_code, slug, project_type, sector_hint, visitor_country, project_title,
              visitor_id, device_summary, referrer_source,
              amount_ngn, anchor_amount_ngn, payment_currency, payment_amount, funnel_step, max_visited_step
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scoping', 'scoping')`
          ).bind(
            id,
            refCode,
            slug,
            projectType,
            sectorHint,
            cfCountry,
            defaultTitle,
            visitorId,
            deviceSummary,
            referrerSource,
            pricing.fallbackNgnAmount,
            config.standard_anchor_fee,
            pricing.currency,
            pricing.commitmentAmount
          ),
          env.DB.prepare(
            `INSERT INTO scoping_messages (session_id, role, content, suggested_replies_json)
             VALUES (?, 'user', ?, '[]')`
          ).bind(id, selectionUserBubble),
          env.DB.prepare(
            `INSERT INTO scoping_messages (session_id, role, content, suggested_replies_json)
             VALUES (?, 'assistant', 'Okay', '[]')`
          ).bind(id),
          env.DB.prepare(
            `INSERT INTO scoping_messages (session_id, role, content, suggested_replies_json)
             VALUES (?, 'assistant', ?, '[]')`
          ).bind(id, promptGreeting),
        ]);

        if (visitorId) {
          await env.DB.prepare(
            `UPDATE telemetry_events
             SET session_id = ?
             WHERE visitor_id = ? AND (session_id IS NULL OR session_id = '')`
          )
            .bind(id, visitorId)
            .run();
          await syncSessionTelemetryStats(env.DB, id);
        }

        const session = await findSessionByIdOrSlug(env.DB, id);
        const messages = await getSessionMessages(env.DB, id);

        console.log(
          JSON.stringify({
            message: 'created scoping session',
            sessionId: id,
            refCode,
            projectType,
          })
        );

        return jsonResponse(
          {
            session: session ? serializeSessionForClient(session) : null,
            messages: messages.map((m) => ({
              id: m.id,
              role: m.role,
              content: m.content,
              suggestedReplies: safeJsonArray(m.suggested_replies_json),
              createdAt: m.created_at,
            })),
            config: toPublicConfig(config, env),
          },
          201
        );
      }

      // 4. Get session by ID, slug, or refCode
      const sessionGetMatch = path.match(/^\/api\/sessions\/([^/]+)$/);
      if (sessionGetMatch && method === 'GET') {
        const idOrSlug = decodeURIComponent(sessionGetMatch[1]);
        const session = await findSessionByIdOrSlug(env.DB, idOrSlug);
        if (!session) return errorResponse('Project session not found', 404);
        const config = await getPlatformConfig(env.DB);
        const messages = await getSessionMessages(env.DB, session.id);

        return jsonResponse({
          session: serializeSessionForClient(session),
          messages: messages.map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            suggestedReplies: safeJsonArray(m.suggested_replies_json),
            createdAt: m.created_at,
          })),
          config: toPublicConfig(config, env),
        });
      }

      // 5. Submit scoping message -> OpenRouter Gemini 3.8 Flash medium thinking
      const messageMatch = path.match(/^\/api\/sessions\/([^/]+)\/messages$/);
      if (messageMatch && method === 'POST') {
        const sessionId = decodeURIComponent(messageMatch[1]);
        const session = await findSessionByIdOrSlug(env.DB, sessionId);
        if (!session) return errorResponse('Session not found', 404);

        const body = await readJsonBody<{ content?: string; warmupContext?: string }>(request);
        const userMessage = (body.content || '').trim();
        const warmupContext = (typeof body.warmupContext === 'string' ? body.warmupContext : '')
          .trim()
          .slice(0, 240);
        if (!userMessage) return errorResponse('Message content is required');
        if (userMessage.length > 2000) return errorResponse('Message too long (max 2000 characters)');

        const config = await getPlatformConfig(env.DB);
        const history = await getSessionMessages(env.DB, session.id);
        const prevSpec = parseExtractedSpec(session.extracted_spec_json);

        const aiResult = await runScopingTurn({
          apiKey: env.OPENROUTER_API_KEY,
          config,
          projectType: session.project_type,
          history,
          userMessage,
          prevSpec,
          prevReadiness: session.readiness_percent || 25,
          visitorCountry: session.visitor_country || 'NG',
          alreadyReady: Boolean(session.is_ready_for_preview === 1 || session.preview_html),
          warmupContext,
        });

        const OPENING_PRESETS = new Set([
          'I want to build a Mobile App',
          'I want to build a Website',
          'I want Both (Website + Mobile App)',
        ]);
        const nextTurnCount =
          history.filter((m) => m.role === 'user' && !OPENING_PRESETS.has(m.content.trim())).length + 1;
        const isGenericPlaceholderTitle =
          /^(?:custom (?:mobile app|business website|website)|website & mobile app platform|confidential engineering audit)$/i.test(
            (session.project_title || '').trim()
          );
        const resolvedTitle =
          aiResult.extractedSpec.scopingTrack === 'audit_nda' &&
          !aiResult.extractedSpec.projectTitle &&
          !aiResult.extractedSpec.businessName
            ? isGenericPlaceholderTitle
              ? ''
              : session.project_title
            : aiResult.extractedSpec.projectTitle ||
              aiResult.extractedSpec.businessName ||
              session.project_title;
        const nextSlug = aiResult.extractedSpec.businessName
          ? slugifyProject(aiResult.extractedSpec.businessName, session.reference_code)
          : session.slug;

        const bubbles =
          aiResult.replies && aiResult.replies.length > 0 ? aiResult.replies : [aiResult.reply];
        const batchStatements = [
          env.DB.prepare(
            `INSERT INTO scoping_messages (session_id, role, content, suggested_replies_json)
             VALUES (?, 'user', ?, '[]')`
          ).bind(session.id, userMessage),
          ...bubbles.map((bubbleText, idx) =>
            env.DB.prepare(
              `INSERT INTO scoping_messages (session_id, role, content, suggested_replies_json)
               VALUES (?, 'assistant', ?, ?)`
            ).bind(
              session.id,
              bubbleText,
              idx === bubbles.length - 1 ? JSON.stringify(aiResult.suggestedReplies) : '[]'
            )
          ),
          env.DB.prepare(
            `UPDATE project_sessions
             SET turn_count = ?,
                 readiness_percent = ?,
                 is_ready_for_preview = ?,
                 extracted_spec_json = ?,
                 project_title = ?,
                 slug = ?,
                 sector_hint = CASE WHEN sector_hint = '' AND ? != '' THEN ? ELSE sector_hint END,
                 updated_at = datetime('now')
             WHERE id = ?`
          ).bind(
            nextTurnCount,
            session.is_ready_for_preview === 1 ? 100 : aiResult.readinessPercent,
            session.is_ready_for_preview === 1 || aiResult.isReadyForPreview ? 1 : 0,
            JSON.stringify(aiResult.extractedSpec),
            resolvedTitle,
            nextSlug,
            warmupContext,
            warmupContext,
            session.id
          ),
        ];

        await env.DB.batch(batchStatements);

        const updatedSession = await findSessionByIdOrSlug(env.DB, session.id);
        const updatedMessages = await getSessionMessages(env.DB, session.id);

        return jsonResponse({
          session: updatedSession ? serializeSessionForClient(updatedSession) : null,
          messages: updatedMessages.map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            suggestedReplies: safeJsonArray(m.suggested_replies_json),
            createdAt: m.created_at,
          })),
          usedFallback: aiResult.usedFallback,
          engineSource: aiResult.engineSource || (aiResult.usedFallback ? 'fallback' : 'openrouter'),
        });
      }

      // 5b. Submit deterministic 4-step guided brief (zero multi-turn AI loops)
      const briefMatch = path.match(/^\/api\/sessions\/([^/]+)\/submit-brief$/);
      if (briefMatch && method === 'POST') {
        const sessionId = decodeURIComponent(briefMatch[1]);
        const session = await findSessionByIdOrSlug(env.DB, sessionId);
        if (!session) return errorResponse('Session not found', 404);

        const body = await readJsonBody<{
          intent?: string;
          ideaText?: string;
          paymentOrGoal?: string;
          brandName?: string;
          pickNameForMe?: boolean;
          scopingTrack?: 'standard' | 'audit_nda';
        }>(request);

        const ideaText = (body.ideaText || '').trim();
        if (!ideaText) return errorResponse('ideaText is required');
        if (ideaText.length > 2000) return errorResponse('ideaText too long (max 2000 characters)');

        const intent = (body.intent || '').trim().slice(0, 120);
        const paymentOrGoal = (body.paymentOrGoal || '').trim().slice(0, 160);
        const track: 'new_build' | 'audit_nda' =
          body.scopingTrack === 'audit_nda' ? 'audit_nda' : 'new_build';

        let paymentPref: 'online_paystack' | 'bank_transfer' | 'no_payment' | 'pins_only' | undefined;
        if (track === 'new_build' && paymentOrGoal) {
          if (/pay online/i.test(paymentOrGoal)) {
            paymentPref = 'online_paystack';
          } else if (/bank transfer|pay on delivery/i.test(paymentOrGoal)) {
            paymentPref = 'bank_transfer';
          } else if (/free|no payment/i.test(paymentOrGoal)) {
            paymentPref = 'no_payment';
          } else if (/member accounts|access pins/i.test(paymentOrGoal)) {
            paymentPref = 'pins_only';
          }
        }

        const pickNameForMe = Boolean(track === 'new_build' && body.pickNameForMe);
        const cleanBrand =
          track === 'audit_nda' || pickNameForMe
            ? ''
            : (body.brandName || '').trim().slice(0, 60);

        const prevSpec = parseExtractedSpec(session.extracted_spec_json);
        const nextSpec = {
          ...prevSpec,
          businessName: cleanBrand,
          projectTitle: cleanBrand,
          coreSummary: ideaText.slice(0, 400),
          industry:
            track === 'audit_nda'
              ? prevSpec.industry || 'Existing System & NDA Review'
              : prevSpec.industry || 'Custom Software',
          platforms:
            session.project_type === 'mobile_app'
              ? 'Android & iOS App'
              : session.project_type === 'website'
              ? 'Web Platform'
              : 'Website, Android & iOS',
          scopingTrack: track,
          paymentPref,
          pickNameForMe: Boolean(track === 'new_build' && (pickNameForMe || !cleanBrand)),
          scopingPillars: { idea: true, actions: true, access: true, name: true },
          scopingSource: 'ai' as const,
        };

        const sectorHint = [
          intent,
          paymentOrGoal,
          track === 'audit_nda' ? '(audit_nda)' : '',
        ]
          .filter(Boolean)
          .join(' · ')
          .slice(0, 240);

        const resolvedTitle = track === 'audit_nda' ? '' : cleanBrand || session.project_title;
        const nextSlug = cleanBrand
          ? slugifyProject(cleanBrand, session.reference_code)
          : session.slug;

        const transcriptInserts = [
          env.DB.prepare(
            `INSERT INTO scoping_messages (session_id, role, content, suggested_replies_json)
             VALUES (?, 'assistant', ?, '[]')`
          ).bind(session.id, 'What are you looking to do?'),
          env.DB.prepare(
            `INSERT INTO scoping_messages (session_id, role, content, suggested_replies_json)
             VALUES (?, 'user', ?, '[]')`
          ).bind(session.id, intent || (track === 'audit_nda' ? 'Confidential / Existing Project' : 'Build something new')),
          env.DB.prepare(
            `INSERT INTO scoping_messages (session_id, role, content, suggested_replies_json)
             VALUES (?, 'assistant', ?, '[]')`
          ).bind(
            session.id,
            track === 'audit_nda'
              ? 'What needs fixing, finishing, or adding?'
              : 'Tell us what you want to build'
          ),
          env.DB.prepare(
            `INSERT INTO scoping_messages (session_id, role, content, suggested_replies_json)
             VALUES (?, 'user', ?, '[]')`
          ).bind(session.id, ideaText),
        ];

        if (paymentOrGoal) {
          transcriptInserts.push(
            env.DB.prepare(
              `INSERT INTO scoping_messages (session_id, role, content, suggested_replies_json)
               VALUES (?, 'assistant', ?, '[]')`
            ).bind(
              session.id,
              track === 'audit_nda'
                ? 'What do you need help with most?'
                : 'Will people pay on this project?'
            ),
            env.DB.prepare(
              `INSERT INTO scoping_messages (session_id, role, content, suggested_replies_json)
               VALUES (?, 'user', ?, '[]')`
            ).bind(session.id, paymentOrGoal)
          );
        }

        if (track === 'new_build') {
          transcriptInserts.push(
            env.DB.prepare(
              `INSERT INTO scoping_messages (session_id, role, content, suggested_replies_json)
               VALUES (?, 'assistant', ?, '[]')`
            ).bind(session.id, 'What name should appear on your preview?'),
            env.DB.prepare(
              `INSERT INTO scoping_messages (session_id, role, content, suggested_replies_json)
               VALUES (?, 'user', ?, '[]')`
            ).bind(session.id, cleanBrand || 'Pick a working name for me')
          );
        }

        await env.DB.batch([
          ...transcriptInserts,
          env.DB.prepare(
            `UPDATE project_sessions
             SET turn_count = 1,
                 readiness_percent = 100,
                 is_ready_for_preview = 1,
                 extracted_spec_json = ?,
                 project_title = ?,
                 slug = ?,
                 sector_hint = ?,
                 updated_at = datetime('now')
             WHERE id = ?`
          ).bind(JSON.stringify(nextSpec), resolvedTitle, nextSlug, sectorHint, session.id),
        ]);

        const updatedSession = await findSessionByIdOrSlug(env.DB, session.id);
        const updatedMessages = await getSessionMessages(env.DB, session.id);
        return jsonResponse({
          session: updatedSession ? serializeSessionForClient(updatedSession) : null,
          messages: updatedMessages.map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            suggestedReplies: safeJsonArray(m.suggested_replies_json),
            createdAt: m.created_at,
          })),
        });
      }

      // 6. Generate custom Front Product Hub Preview (max 2 generations per session)
      const previewMatch = path.match(/^\/api\/sessions\/([^/]+)\/generate-preview$/);
      if (previewMatch && method === 'POST') {
        const sessionId = decodeURIComponent(previewMatch[1]);
        const session = await findSessionByIdOrSlug(env.DB, sessionId);
        if (!session) return errorResponse('Session not found', 404);

        const body = await readJsonBody<{ forceRegenerate?: boolean }>(request).catch(() => ({
          forceRegenerate: false,
        }));

        if (session.preview_html && !body.forceRegenerate) {
          return jsonResponse({
            session: serializeSessionForClient(session),
            reusedExisting: true,
          });
        }

        if (session.preview_generation_count >= 2) {
          if (session.preview_html) {
            return jsonResponse({
              session: serializeSessionForClient(session),
              rateLimited: true,
            });
          }
          return errorResponse('Preview generation limit reached for this session', 429);
        }

        const config = await getPlatformConfig(env.DB);
        const existingBlueprint = parsePreviewBlueprint(session.preview_html);

        // Allow redo/regeneration ONLY when live AI is enabled (never in offline/fallback-only mode)
        const aiRedoEnabled = config.ai_mode !== 'instant_only' && Boolean(env.OPENROUTER_API_KEY?.trim());
        if (session.preview_html && body.forceRegenerate && !aiRedoEnabled) {
          return jsonResponse({
            session: serializeSessionForClient(session),
            reusedExisting: true,
            usedFallback: true,
          });
        }

        const history = await getSessionMessages(env.DB, session.id);
        const spec = parseExtractedSpec(session.extracted_spec_json);

        // Track B (Existing Codebase / Confidential NDA): 1 fast AI executive summary call (deterministic fallback on failure)
        if (spec.scopingTrack === 'audit_nda') {
          const summaryRes = await generateConfidentialAuditSummary({
            apiKey: env.OPENROUTER_API_KEY,
            config,
            projectType: session.project_type,
            history,
            spec,
            visitorCountry: session.visitor_country || 'NG',
          });
          await env.DB.prepare(
            `UPDATE project_sessions
             SET extracted_spec_json = ?,
                 preview_html = ?,
                 preview_generation_count = CASE WHEN preview_generation_count = 0 THEN 1 ELSE preview_generation_count END,
                 funnel_step = 'preview_ready',
                 updated_at = datetime('now')
             WHERE id = ?`
          )
            .bind(JSON.stringify(summaryRes.spec), '<!-- ALIAX_AUDIT_BRIEF -->', session.id)
            .run();

          const updated = await findSessionByIdOrSlug(env.DB, session.id);
          return jsonResponse({
            session: updated ? serializeSessionForClient(updated) : null,
            usedFallback: summaryRes.usedFallback,
          });
        }

        const generated = await generateFrontPreview({
          apiKey: env.OPENROUTER_API_KEY,
          config,
          projectType: session.project_type,
          history,
          spec,
          existingBlueprint,
          visitorCountry: session.visitor_country || 'NG',
        });

        const shouldSaveInventedName = Boolean(
          generated.inventedBrandName && !spec.businessName?.trim()
        );
        const nextSpec = shouldSaveInventedName
          ? {
              ...spec,
              businessName: generated.inventedBrandName!,
              projectTitle: generated.inventedBrandName!,
              pickNameForMe: false,
            }
          : spec;
        const nextProjectTitle = shouldSaveInventedName
          ? generated.inventedBrandName!
          : session.project_title;
        const nextSlug = shouldSaveInventedName
          ? slugifyProject(generated.inventedBrandName!, session.reference_code)
          : session.slug;

        await env.DB.prepare(
          `UPDATE project_sessions
           SET extracted_spec_json = ?,
               project_title = ?,
               slug = ?,
               preview_html = ?,
               preview_generation_count = preview_generation_count + 1,
               funnel_step = 'preview_ready',
               updated_at = datetime('now')
           WHERE id = ?`
        )
          .bind(
            JSON.stringify(nextSpec),
            nextProjectTitle,
            nextSlug,
            generated.html,
            session.id
          )
          .run();

        const updated = await findSessionByIdOrSlug(env.DB, session.id);
        return jsonResponse({
          session: updated ? serializeSessionForClient(updated) : null,
          usedFallback: generated.usedFallback,
        });
      }

      // 7. Sync progressive funnel state + capture Step 3 WhatsApp lead immediately
      const funnelMatch = path.match(/^\/api\/sessions\/([^/]+)\/funnel$/);
      if (funnelMatch && method === 'PATCH') {
        const sessionId = decodeURIComponent(funnelMatch[1]);
        const session = await findSessionByIdOrSlug(env.DB, sessionId);
        if (!session) return errorResponse('Session not found', 404);

        const body = await readJsonBody<{
          triggeredFeature?: string;
          ownershipMode?: OwnershipMode | null;
          projectTitle?: string;
          ownerName?: string;
          notifMethod?: NotifMethod;
          notifContact?: string;
          notifDisplay?: string;
          contactCaptured?: boolean;
          funnelStep?: string;
          maxVisitedStep?: string;
          launchTimeline?: string;
          budgetRange?: string;
          audioQualified?: boolean;
        }>(request);

        const nextTitle = (body.projectTitle ?? session.project_title).trim();
        const nextSlug =
          nextTitle && nextTitle !== session.project_title
            ? slugifyProject(nextTitle, session.reference_code)
            : session.slug;
        const nextNotifMethod = body.notifMethod ?? session.notif_method;
        const rawNotifContact = (body.notifContact ?? session.notif_contact).trim();
        let nextNotifContact = rawNotifContact;
        let nextNotifDisplay = (body.notifDisplay ?? session.notif_display).trim();

        if (body.notifContact !== undefined && rawNotifContact) {
          if (nextNotifMethod === 'whatsapp' || nextNotifMethod === 'sms') {
            if (!isValidInternationalOrNgPhone(rawNotifContact, session.visitor_country)) {
              return errorResponse('Please enter a valid WhatsApp or phone number');
            }
            nextNotifContact = normalizePhoneForMarket(rawNotifContact, session.visitor_country);
            if (!nextNotifDisplay) {
              nextNotifDisplay = formatPhoneDisplay(rawNotifContact, session.visitor_country);
            }
          }
        }

        const nextDerivedEmail =
          nextNotifMethod === 'email' && nextNotifContact.includes('@')
            ? nextNotifContact
            : buildCustomerEmail({
                ...session,
                notif_method: nextNotifMethod,
                notif_contact: nextNotifContact,
              });

        const becomingCaptured =
          Boolean(body.contactCaptured) && session.contact_captured === 0 && Boolean(nextNotifContact);

        const nextLaunchTimeline = (
          body.launchTimeline !== undefined ? body.launchTimeline : session.launch_timeline || ''
        )
          .trim()
          .slice(0, 120);
        const nextBudgetRange = (
          body.budgetRange !== undefined ? body.budgetRange : session.budget_range || ''
        )
          .trim()
          .slice(0, 120);

        let nextMaxVisitedStep = session.max_visited_step || 'entry';
        let bestMaxRank = FUNNEL_STEP_RANK[nextMaxVisitedStep] ?? 0;
        for (const candidate of [session.max_visited_step, body.maxVisitedStep, body.funnelStep]) {
          if (!candidate) continue;
          const candidateRank = FUNNEL_STEP_RANK[candidate] ?? 0;
          if (candidateRank > bestMaxRank) {
            bestMaxRank = candidateRank;
            nextMaxVisitedStep = candidate;
          }
        }

        await env.DB.prepare(
          `UPDATE project_sessions
           SET triggered_feature = ?,
               ownership_mode = ?,
               project_title = ?,
               slug = ?,
               owner_name = ?,
               notif_method = ?,
               notif_contact = ?,
               notif_display = ?,
               derived_email = ?,
               contact_captured = ?,
               funnel_step = ?,
               max_visited_step = ?,
               launch_timeline = ?,
               budget_range = ?,
               audio_qualified = ?,
               updated_at = datetime('now')
           WHERE id = ?`
        )
          .bind(
            body.triggeredFeature ?? session.triggered_feature,
            body.ownershipMode !== undefined ? body.ownershipMode : session.ownership_mode,
            nextTitle || session.project_title,
            nextSlug,
            (body.ownerName ?? session.owner_name).trim(),
            nextNotifMethod,
            nextNotifContact,
            nextNotifDisplay,
            nextDerivedEmail,
            body.contactCaptured || session.contact_captured ? 1 : 0,
            body.funnelStep ?? session.funnel_step,
            nextMaxVisitedStep,
            nextLaunchTimeline,
            nextBudgetRange,
            body.audioQualified || session.audio_qualified ? 1 : 0,
            session.id
          )
          .run();

        const updated = await findSessionByIdOrSlug(env.DB, session.id);

        if (becomingCaptured && updated) {
          const config = await getPlatformConfig(env.DB);
          const updatedSpec = parseExtractedSpec(updated.extracted_spec_json);
          const leadAlertTitle =
            updatedSpec.scopingTrack === 'audit_nda'
              ? 'New Lead Contact Captured [NDA / EXISTING PROJECT]'
              : body.funnelStep === 'preview_ready'
              ? 'New Lead Contact Captured (Preview Unlock)'
              : 'New Lead Contact Captured (Step 3)';
          ctx.waitUntil(
            sendTelegramAlert(config, env, leadAlertTitle, [
              `Ref: #${updated.reference_code}`,
              `Owner: ${updated.owner_name || 'Pending'}`,
              `Project: ${updated.project_title}`,
              `Channel: ${updated.notif_method.toUpperCase()} (${updated.notif_display || updated.notif_contact})`,
              `Country: ${(updated.visitor_country || 'NG').toUpperCase()}`,
              `Type: ${updated.project_type}`,
            ])
          );
        }

        return jsonResponse({
          session: updated ? serializeSessionForClient(updated, false) : null,
        });
      }

      // 8. Exit-intent "Having issues? Need help?" inquiry desk (zero login required)
      if (path === '/api/inquiries' && method === 'POST') {
        const body = await readJsonBody<{
          sessionId?: string | null;
          fromStep?: string;
          whatsappContact?: string;
          question?: string;
        }>(request);

        const question = (body.question || '').trim();
        const whatsappContact = (body.whatsappContact || '').trim();
        if (!question) return errorResponse('Please describe your question first');
        if (!whatsappContact || whatsappContact.replace(/\D/g, '').length < 7) {
          return errorResponse('Please include a valid WhatsApp or phone number so we can reply');
        }

        const config = await getPlatformConfig(env.DB);
        const inquiryId = generateUniqueId();

        await env.DB.prepare(
          `INSERT INTO exit_inquiries (
            id, session_id, from_step, whatsapp_contact, question, price_seen, anchor_price_seen
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            inquiryId,
            body.sessionId || null,
            body.fromStep || 'ownership_setup',
            whatsappContact,
            question,
            config.commitment_fee,
            config.standard_anchor_fee
          )
          .run();

        ctx.waitUntil(
          sendTelegramAlert(config, env, 'Pre-Payment Exit Inquiry ("Having issues?")', [
            `Contact: ${whatsappContact}`,
            `Step: ${body.fromStep || 'unknown'}`,
            `Price Seen: ₦${config.commitment_fee.toLocaleString()} (Anchor ₦${config.standard_anchor_fee.toLocaleString()})`,
            `Question: ${question}`,
          ])
        );

        return jsonResponse(
          {
            inquiryId,
            priceSeen: config.commitment_fee,
            status: 'open',
          },
          201
        );
      }

      // 9. Funnel telemetry endpoint
      if (path === '/api/telemetry' && method === 'POST') {
        const body = await readJsonBody<{
          sessionId?: string | null;
          visitorId?: string;
          deviceSummary?: string;
          referrerSource?: string;
          events?: Array<{
            eventId?: string;
            clientSeq?: number;
            clientTs?: number;
            actionName?: string;
            category?: string;
            step?: string;
            meta?: Record<string, unknown>;
          }>;
        }>(request);

        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          return errorResponse('Invalid telemetry payload', 400);
        }

        const rawSessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
        const resolvedInitialSessionId =
          rawSessionId && !rawSessionId.startsWith('pending_') ? rawSessionId : null;
        const visitorId =
          typeof body.visitorId === 'string' ? body.visitorId.trim().slice(0, 120) : '';
        const deviceSummary =
          typeof body.deviceSummary === 'string' ? body.deviceSummary.trim().slice(0, 200) : '';
        const referrerSource =
          typeof body.referrerSource === 'string' ? body.referrerSource.trim().slice(0, 200) : '';
        const rawEvents = Array.isArray(body.events) ? body.events.slice(0, 60) : [];
        const events = rawEvents.filter(
          (ev): ev is NonNullable<(typeof rawEvents)[number]> =>
            Boolean(ev) && typeof ev === 'object' && !Array.isArray(ev)
        );

        await withAutoInit(env.DB, async () => {
          let sessionId = resolvedInitialSessionId;
          if (!sessionId && visitorId) {
            const matchedSession = await env.DB.prepare(
              'SELECT id FROM project_sessions WHERE visitor_id = ? ORDER BY created_at DESC LIMIT 1'
            )
              .bind(visitorId)
              .first<{ id: string }>();
            if (matchedSession?.id) {
              sessionId = matchedSession.id;
            }
          }

          if (events.length > 0) {
            await env.DB.batch(
              events.map((ev) => {
                const eventId = String(ev.eventId || '').trim().slice(0, 120);
                const clientSeq = Number.isFinite(Number(ev.clientSeq))
                  ? Math.max(0, Math.floor(Number(ev.clientSeq)))
                  : 0;
                const clientTs = Number.isFinite(Number(ev.clientTs))
                  ? Math.max(0, Math.floor(Number(ev.clientTs)))
                  : 0;
                const actionName = String(ev.actionName || '').trim().slice(0, 120) || 'event';
                const category = String(ev.category || '').trim().slice(0, 60) || 'funnel';
                const step = String(ev.step || '').trim().slice(0, 60);
                const metaJson = JSON.stringify(
                  ev.meta && typeof ev.meta === 'object' && !Array.isArray(ev.meta) ? ev.meta : {}
                );
                return env.DB.prepare(
                  `INSERT OR IGNORE INTO telemetry_events (
                    event_id, session_id, visitor_id, client_seq, client_ts,
                    action_name, category, step, meta_json
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
                ).bind(
                  eventId,
                  sessionId,
                  visitorId,
                  clientSeq,
                  clientTs,
                  actionName,
                  category,
                  step,
                  metaJson
                );
              })
            );
          }

          if (sessionId) {
            if (visitorId) {
              await env.DB.prepare(
                `UPDATE telemetry_events
                 SET session_id = ?
                 WHERE visitor_id = ? AND (session_id IS NULL OR session_id = '')`
              )
                .bind(sessionId, visitorId)
                .run();
            }

            await syncSessionTelemetryStats(env.DB, sessionId, {
              visitorId,
              deviceSummary,
              referrerSource,
            });
          }
        });

        return jsonResponse({ ok: true, count: events.length });
      }

      // 10. Initialize Korapay / Checkout transaction
      if (path === '/api/payments/init' && method === 'POST') {
        const body = await readJsonBody<{
          sessionId?: string;
          channel?: string;
          forceNgn?: boolean;
        }>(request);
        if (!body.sessionId) return errorResponse('sessionId is required');
        const session = await findSessionByIdOrSlug(env.DB, body.sessionId);
        if (!session) return errorResponse('Session not found', 404);

        const config = await getPlatformConfig(env.DB);
        const pricing = getLocalizedStage4Pricing(session.visitor_country, config.commitment_fee);
        const amountNgn = pricing.fallbackNgnAmount;
        const billingCurrency = body.forceNgn ? 'NGN' : pricing.currency;
        const billingAmount = body.forceNgn ? amountNgn : pricing.commitmentAmount;
        const defaultChannel =
          body.channel || (billingCurrency === 'NGN' ? 'bank_transfer' : 'card');

        const reference = buildKorapayReference(session.reference_code);
        const customerEmail = session.derived_email || buildCustomerEmail(session);
        const customerName = sanitizeKorapayText(
          session.owner_name || session.project_title || 'Aliax Client',
          'Aliax Client',
          60
        );
        const sessionSpec = parseExtractedSpec(session.extracted_spec_json);
        const isAuditTrack =
          sessionSpec.scopingTrack === 'audit_nda' ||
          Boolean(session.preview_html && session.preview_html.includes('ALIAX_AUDIT_BRIEF'));
        const narration = sanitizeKorapayText(
          isAuditTrack
            ? `Aliax Services Confidential Setup ${session.reference_code}`
            : `Aliax Services Stage-1 Setup ${session.reference_code}`,
          isAuditTrack ? 'Aliax Services Confidential Setup' : 'Aliax Services Stage-1 Setup',
          80
        );
        const notificationUrl =
          url.protocol === 'https:' ? `${url.origin}/api/webhooks/korapay` : '';
        const publicConfig = toPublicConfig(config, env);

        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO payment_transactions (session_id, reference, amount_ngn, currency, status, channel)
             VALUES (?, ?, ?, ?, 'initialized', ?)`
          ).bind(session.id, reference, billingAmount, billingCurrency, defaultChannel),
          env.DB.prepare(
            `UPDATE project_sessions
             SET korapay_reference = ?,
                 amount_ngn = ?,
                 anchor_amount_ngn = ?,
                 payment_currency = ?,
                 payment_amount = ?,
                 derived_email = ?,
                 funnel_step = 'final_commitment',
                 updated_at = datetime('now')
             WHERE id = ?`
          ).bind(
            reference,
            amountNgn,
            config.standard_anchor_fee,
            billingCurrency,
            billingAmount,
            customerEmail,
            session.id
          ),
        ]);

        return jsonResponse({
          reference,
          amount: billingAmount,
          amountNgn,
          currency: billingCurrency,
          fallbackNgnAmount: amountNgn,
          customerName,
          customerEmail,
          korapayPublicKey: publicConfig.korapayPublicKey,
          hasLiveKorapayKey: publicConfig.hasLiveKorapayKey,
          narration,
          notificationUrl,
          metadata: {
            sessionId: session.id,
            refCode: session.reference_code,
            currency: billingCurrency,
          },
        });
      }

      // 11. Verify Korapay payment (live server-to-server OR explicit unconfigured local demo confirmation)
      if (path === '/api/payments/verify' && method === 'POST') {
        const body = await readJsonBody<{
          sessionId?: string;
          reference?: string;
          sandboxDemo?: boolean;
        }>(request);

        if (!body.sessionId || !body.reference) {
          return errorResponse('sessionId and reference are required');
        }

        const session = await findSessionByIdOrSlug(env.DB, body.sessionId);
        if (!session) return errorResponse('Session not found', 404);

        const config = await getPlatformConfig(env.DB);
        const secretKey = (env.KORAPAY_SECRET_KEY || '').trim();

        if (!secretKey) {
          if (!body.sandboxDemo) {
            return errorResponse(
              'Korapay secret key is not configured on the server yet. Please upload your transfer receipt instead.',
              400
            );
          }

          const host = url.hostname;
          const isLocalTest = host === 'localhost' || host === '127.0.0.1' || host === 'example.com';
          if (!isLocalTest) {
            return errorResponse('Demo verification is disabled on production hosts without Korapay keys', 403);
          }

          await env.DB.batch([
            env.DB.prepare(
              `UPDATE payment_transactions
               SET status = 'success', channel = 'sandbox_demo', verified_at = datetime('now'), raw_payload_json = ?
               WHERE reference = ?`
            ).bind(JSON.stringify({ mode: 'sandbox_demo', host }), body.reference),
            env.DB.prepare(
              `UPDATE project_sessions
               SET payment_status = 'paid',
                   payment_channel = 'sandbox_demo',
                   korapay_reference = ?,
                   funnel_step = 'paid_kickoff',
                   paid_at = datetime('now'),
                   updated_at = datetime('now')
               WHERE id = ?`
            ).bind(body.reference, session.id),
          ]);

          const updated = await findSessionByIdOrSlug(env.DB, session.id);
          return jsonResponse({
            verified: true,
            session: updated ? serializeSessionForClient(updated) : null,
          });
        }

        const tx = await env.DB.prepare(
          'SELECT * FROM payment_transactions WHERE reference = ? LIMIT 1'
        )
          .bind(body.reference)
          .first<PaymentTransactionRow>();
        const expectedCurrency = (tx?.currency || session.payment_currency || 'NGN').toUpperCase();
        const expectedAmount =
          tx && tx.amount_ngn > 0
            ? tx.amount_ngn
            : session.payment_amount && session.payment_amount > 0
            ? session.payment_amount
            : config.commitment_fee;

        const verifyUrl = `https://api.korapay.com/merchant/api/v1/charges/${encodeURIComponent(
          body.reference
        )}`;
        const verifyRes = await fetch(verifyUrl, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            Accept: 'application/json',
          },
        });
        const verifyPayload = (await verifyRes.json().catch(() => ({}))) as Record<
          string,
          unknown
        >;
        const verifyData = (verifyPayload.data || {}) as Record<string, unknown>;
        const verifyStatus = String(verifyData.status || '').toLowerCase();
        const verifyTxStatus = String(
          verifyData.transaction_status || verifyData.status || ''
        ).toLowerCase();
        const paidCurrency = String(verifyData.currency || '').toUpperCase();
        const paidAmount = Number(verifyData.amount || verifyData.amount_paid || 0);
        const paidChannel = String(
          verifyData.payment_method || verifyData.channel || 'bank_transfer'
        );

        const matchesExpected =
          (paidCurrency === expectedCurrency && paidAmount >= expectedAmount) ||
          (paidCurrency === 'NGN' && paidAmount >= config.commitment_fee);

        const check = {
          verified:
            verifyRes.ok &&
            verifyPayload.status === true &&
            verifyStatus === 'success' &&
            verifyTxStatus !== 'underpaid' &&
            matchesExpected,
          status: verifyStatus || (verifyRes.ok ? 'unknown' : 'failed'),
          amount: paidAmount,
          currency: paidCurrency || expectedCurrency,
          channel: paidChannel,
          rawPayload: verifyPayload,
          error: undefined as string | undefined,
        };
        if (!check.verified) {
          check.error = String(
            verifyPayload.message || 'Transaction not confirmed successful yet'
          );
        }

        if (!check.verified) {
          await env.DB.prepare(
            `UPDATE payment_transactions
             SET status = ?, raw_payload_json = ?
             WHERE reference = ?`
          )
            .bind(check.status, JSON.stringify(check.rawPayload), body.reference)
            .run();

          return jsonResponse({
            verified: false,
            status: check.status,
            message: check.error || 'Payment still pending bank confirmation',
          });
        }

        const wasAlreadyPaid = session.payment_status === 'paid';
        await env.DB.batch([
          env.DB.prepare(
            `UPDATE payment_transactions
             SET status = 'success', channel = ?, verified_at = datetime('now'), raw_payload_json = ?
             WHERE reference = ?`
          ).bind(check.channel, JSON.stringify(check.rawPayload), body.reference),
          env.DB.prepare(
            `UPDATE project_sessions
             SET payment_status = 'paid',
                 payment_channel = ?,
                 payment_currency = ?,
                 payment_amount = ?,
                 korapay_reference = ?,
                 funnel_step = 'paid_kickoff',
                 paid_at = COALESCE(paid_at, datetime('now')),
                 updated_at = datetime('now')
             WHERE id = ?`
          ).bind(
            check.channel,
            check.currency,
            Math.round(check.amount || expectedAmount),
            body.reference,
            session.id
          ),
        ]);

        const updated = await findSessionByIdOrSlug(env.DB, session.id);
        if (updated && !wasAlreadyPaid) {
          const paidLabel = formatMoney(check.amount || expectedAmount, check.currency);
          ctx.waitUntil(
            sendTelegramAlert(config, env, `${paidLabel} Korapay Payment Confirmed!`, [
              `Ref: #${updated.reference_code}`,
              `Owner: ${updated.owner_name}`,
              `Project: ${updated.project_title}`,
              `Contact: ${updated.notif_display || updated.notif_contact}`,
              `Channel: ${check.channel}`,
              `Currency: ${check.currency}`,
            ])
          );
        }

        return jsonResponse({
          verified: true,
          session: updated ? serializeSessionForClient(updated) : null,
        });
      }

      // 12. Backup receipt proof upload to Cloudflare R2 (for NIP bank transfer delays or direct transfers)
      if (path === '/api/payments/upload-proof' && method === 'POST') {
        const formData = await request.formData();
        const sessionId = String(formData.get('sessionId') || '').trim();
        const file = formData.get('proof');

        if (!sessionId) return errorResponse('sessionId is required');
        if (!(file instanceof File)) return errorResponse('Receipt file is required');
        if (file.size === 0 || file.size > 8 * 1024 * 1024) {
          return errorResponse('Receipt file must be between 1 byte and 8 MB');
        }

        const allowedTypes = [
          'image/png',
          'image/jpeg',
          'image/jpg',
          'image/webp',
          'application/pdf',
        ];
        const mimeType = file.type || 'application/octet-stream';
        if (!allowedTypes.includes(mimeType)) {
          return errorResponse('Only PNG, JPG, WEBP, or PDF receipts are accepted');
        }

        const session = await findSessionByIdOrSlug(env.DB, sessionId);
        if (!session) return errorResponse('Session not found', 404);

        const ext = mimeType === 'application/pdf' ? 'pdf' : mimeType.split('/')[1] || 'png';
        const r2Key = `proofs/${session.id}-${generateUniqueId()}.${ext}`;
        const buf = await file.arrayBuffer();

        await env.MEDIA_BUCKET.put(r2Key, buf, {
          httpMetadata: { contentType: mimeType },
          customMetadata: {
            sessionId: session.id,
            refCode: session.reference_code,
          },
        });

        await env.DB.prepare(
          `UPDATE project_sessions
           SET payment_status = CASE WHEN payment_status = 'paid' THEN 'paid' ELSE 'proof_uploaded' END,
               payment_channel = CASE WHEN payment_channel = '' THEN 'bank_transfer_receipt' ELSE payment_channel END,
               proof_r2_key = ?,
               proof_mime_type = ?,
               funnel_step = 'paid_kickoff',
               updated_at = datetime('now')
           WHERE id = ?`
        )
          .bind(r2Key, mimeType, session.id)
          .run();

        const config = await getPlatformConfig(env.DB);
        const updated = await findSessionByIdOrSlug(env.DB, session.id);

        if (updated) {
          ctx.waitUntil(
            sendTelegramAlert(config, env, 'Bank Transfer Receipt Uploaded!', [
              `Ref: #${updated.reference_code}`,
              `Owner: ${updated.owner_name}`,
              `Project: ${updated.project_title}`,
              `Contact: ${updated.notif_display || updated.notif_contact}`,
              `Amount: ₦${config.commitment_fee.toLocaleString()}`,
            ])
          );
        }

        return jsonResponse({
          uploaded: true,
          session: updated ? serializeSessionForClient(updated) : null,
        });
      }

      // 13. Korapay Webhook endpoint (HMAC-SHA256 verified against x-korapay-signature)
      if (path === '/api/webhooks/korapay' && method === 'POST') {
        const signature = request.headers.get('x-korapay-signature') || '';
        const payload = await readJsonBody<{
          event?: string;
          data?: Record<string, unknown>;
        }>(request);

        const secretKey = (env.KORAPAY_SECRET_KEY || '').trim();
        if (!secretKey) {
          return errorResponse('Webhook secret key not configured', 503);
        }

        if (!payload.data || typeof payload.data !== 'object') {
          return errorResponse('Missing webhook data object', 400);
        }

        const validSig = await verifyKorapayWebhookSignature(payload.data, signature, secretKey);
        if (!validSig) {
          console.error(JSON.stringify({ message: 'invalid korapay webhook signature' }));
          return errorResponse('Invalid webhook signature', 401);
        }

        if (payload.event === 'charge.success') {
          const paymentRef = String(
            payload.data.payment_reference || payload.data.reference || ''
          ).trim();
          const amountPaid = Number(payload.data.amount || 0);
          const currency = String(payload.data.currency || 'NGN').toUpperCase();
          const txStatus = String(payload.data.transaction_status || payload.data.status || 'success').toLowerCase();
          const channel = String(payload.data.payment_method || 'bank_transfer');

          const tx = await withAutoInit(env.DB, () =>
            env.DB.prepare('SELECT * FROM payment_transactions WHERE reference = ? LIMIT 1')
              .bind(paymentRef)
              .first<PaymentTransactionRow>()
          );

          const config = await getPlatformConfig(env.DB);
          const txCurrency = (tx?.currency || 'NGN').toUpperCase();
          const validCurrencyAndAmount =
            tx &&
            ((currency === txCurrency && amountPaid >= tx.amount_ngn) ||
              (currency === 'NGN' && amountPaid >= config.commitment_fee));

          if (tx && txStatus !== 'underpaid' && validCurrencyAndAmount) {
            const wasAlreadyPaid = tx.status === 'success';
            await env.DB.batch([
              env.DB.prepare(
                `UPDATE payment_transactions
                 SET status = 'success', channel = ?, verified_at = datetime('now'), raw_payload_json = ?
                 WHERE reference = ?`
              ).bind(channel, JSON.stringify(payload), paymentRef),
              env.DB.prepare(
                `UPDATE project_sessions
                 SET payment_status = 'paid',
                     payment_channel = ?,
                     payment_currency = ?,
                     payment_amount = ?,
                     korapay_reference = ?,
                     funnel_step = 'paid_kickoff',
                     paid_at = COALESCE(paid_at, datetime('now')),
                     updated_at = datetime('now')
                 WHERE id = ?`
              ).bind(channel, currency, Math.round(amountPaid), paymentRef, tx.session_id),
            ]);

            const session = await findSessionByIdOrSlug(env.DB, tx.session_id);
            if (session && !wasAlreadyPaid) {
              const paidLabel = formatMoney(amountPaid, currency);
              ctx.waitUntil(
                sendTelegramAlert(config, env, `Korapay Webhook Confirmed (${paidLabel})`, [
                  `Ref: #${session.reference_code}`,
                  `Owner: ${session.owner_name}`,
                  `Project: ${session.project_title}`,
                  `Contact: ${session.notif_display || session.notif_contact}`,
                ])
              );
            }
          }
        } else if (payload.event === 'charge.failed') {
          const paymentRef = String(
            payload.data.payment_reference || payload.data.reference || ''
          ).trim();
          if (paymentRef) {
            await withAutoInit(env.DB, () =>
              env.DB.prepare(
                `UPDATE payment_transactions
                 SET status = 'failed', raw_payload_json = ?
                 WHERE reference = ? AND status = 'initialized'`
              )
                .bind(JSON.stringify(payload), paymentRef)
                .run()
            );
          }
        }

        return jsonResponse({ received: true });
      }

      // 14. Public Stage-1 Interactive Prototype endpoint (/api/stage1/:slug)
      const stage1Match = path.match(/^\/api\/stage1\/([^/]+)$/);
      if (stage1Match && method === 'GET') {
        const slug = decodeURIComponent(stage1Match[1]);
        const session = await findSessionByIdOrSlug(env.DB, slug);
        if (!session) return errorResponse('Stage-1 prototype not found', 404);

        const adminBypass = await isAdminAuthorized(request, env);
        if (!session.stage1_published && !adminBypass) {
          return errorResponse('Stage-1 working prototype is still being prepared by your engineer', 403);
        }

        const config = await getPlatformConfig(env.DB);
        return jsonResponse({
          session: {
            id: session.id,
            referenceCode: session.reference_code,
            slug: session.slug,
            projectTitle: session.project_title,
            ownerName: session.owner_name,
            stage1Html: session.stage1_prototype_html,
            stage1Published: Boolean(session.stage1_published),
          },
          config: toPublicConfig(config, env),
        });
      }

      // 15. R2 Media streaming endpoint (/api/media/:folder/:filename)
      const mediaMatch = path.match(/^\/api\/media\/(audio|proofs)\/([^/]+)$/);
      if (mediaMatch && method === 'GET') {
        const folder = mediaMatch[1];
        const filename = decodeURIComponent(mediaMatch[2]);
        const r2Key = `${folder}/${filename}`;

        if (folder === 'proofs') {
          const adminOk = await isAdminAuthorized(request, env);
          const sessionIdQuery = url.searchParams.get('session_id') || '';
          if (!adminOk) {
            if (!sessionIdQuery) return errorResponse('Unauthorized receipt access', 401);
            const owningSession = await withAutoInit(env.DB, () =>
              env.DB.prepare(
                'SELECT id FROM project_sessions WHERE id = ? AND proof_r2_key = ? LIMIT 1'
              )
                .bind(sessionIdQuery, r2Key)
                .first()
            );
            if (!owningSession) return errorResponse('Unauthorized receipt access', 401);
          }
        }

        const rangeHeader = request.headers.get('range');
        const obj = await env.MEDIA_BUCKET.get(
          r2Key,
          rangeHeader ? { range: request.headers } : undefined
        );
        if (!obj) return errorResponse('Media file not found', 404);

        const headers = new Headers();
        obj.writeHttpMetadata(headers);
        headers.set('etag', obj.httpEtag);
        headers.set('accept-ranges', 'bytes');
        headers.set(
          'cache-control',
          folder === 'audio' ? 'public, max-age=3600' : 'private, max-age=300'
        );

        return new Response(obj.body, {
          status: rangeHeader && obj.range ? 206 : 200,
          headers,
        });
      }

      // =========================================================================
      // ADMIN ENDPOINTS (Constant-Time Protected by ADMIN_PASSCODE)
      // =========================================================================
      if (path.startsWith('/api/admin/')) {
        const ok = await isAdminAuthorized(request, env);
        if (!ok) {
          return errorResponse('Invalid admin passcode', 401);
        }

        if (path === '/api/admin/overview' && method === 'GET') {
          const config = await getPlatformConfig(env.DB);
          await ensureMaxVisitedStepCleanup(env.DB);
          const sessionsRes = await env.DB.prepare(
            `SELECT * FROM project_sessions ORDER BY created_at DESC LIMIT 200`
          ).all<ProjectSessionRow>();
          const inquiriesRes = await env.DB.prepare(
            `SELECT * FROM exit_inquiries ORDER BY created_at DESC LIMIT 100`
          ).all<ExitInquiryRow>();
          const telemetryRes = await env.DB.prepare(
            `SELECT action_name, COUNT(*) as total FROM telemetry_events GROUP BY action_name`
          ).all<{ action_name: string; total: number }>();

          const sessions = (sessionsRes.results || []).map((s) =>
            serializeSessionForClient(s, false)
          );
          const metrics = {
            totalSessions: sessions.length,
            previewsGenerated: sessions.filter((s) => s.hasPreview).length,
            contactsCaptured: sessions.filter((s) => s.contactCaptured).length,
            proofsUploaded: sessions.filter((s) => s.paymentStatus === 'proof_uploaded').length,
            paidCount: sessions.filter((s) => s.paymentStatus === 'paid').length,
            exitInquiriesCount: (inquiriesRes.results || []).length,
            revenueNgn: sessions
              .filter((s) => s.paymentStatus === 'paid')
              .reduce((sum, s) => sum + s.amountNgn, 0),
          };

          const funnelDropoff = computeFunnelDropoff(sessions);

          return jsonResponse({
            metrics,
            funnelDropoff,
            sessions,
            inquiries: inquiriesRes.results || [],
            telemetryCounts: telemetryRes.results || [],
            config,
            hasOpenRouterKey: Boolean((env.OPENROUTER_API_KEY || '').trim()),
            hasKorapaySecretKey: Boolean((env.KORAPAY_SECRET_KEY || '').trim()),
          });
        }

        const adminManageMatch = path.match(/^\/api\/admin\/sessions\/([^/]+)\/manage$/);
        if (adminManageMatch && method === 'PATCH') {
          const id = decodeURIComponent(adminManageMatch[1]);
          const session = await findSessionByIdOrSlug(env.DB, id);
          if (!session) return errorResponse('Session not found', 404);

          const body = await readJsonBody<{
            adminFlag?: AdminFlag;
            adminNotes?: string;
          }>(request);

          const nextFlag: AdminFlag =
            body.adminFlag !== undefined && VALID_ADMIN_FLAGS.has(body.adminFlag)
              ? body.adminFlag
              : ((session.admin_flag || '') as AdminFlag);
          const nextNotes =
            body.adminNotes !== undefined
              ? String(body.adminNotes).trim().slice(0, 2000)
              : (session.admin_notes || '');

          await env.DB.prepare(
            `UPDATE project_sessions
             SET admin_flag = ?,
                 admin_notes = ?,
                 updated_at = datetime('now')
             WHERE id = ?`
          )
            .bind(nextFlag, nextNotes, session.id)
            .run();

          const updated = await findSessionByIdOrSlug(env.DB, session.id);
          return jsonResponse({ session: updated ? serializeSessionForClient(updated, false) : null });
        }

        const adminSessionMatch = path.match(/^\/api\/admin\/sessions\/([^/]+)$/);
        if (adminSessionMatch && method === 'GET') {
          const id = decodeURIComponent(adminSessionMatch[1]);
          const session = await findSessionByIdOrSlug(env.DB, id);
          if (!session) return errorResponse('Session not found', 404);

          const messages = await getSessionMessages(env.DB, session.id);
          const txRes = await env.DB.prepare(
            'SELECT * FROM payment_transactions WHERE session_id = ? ORDER BY id DESC'
          )
            .bind(session.id)
            .all<PaymentTransactionRow>();
          const eventsRes = await env.DB.prepare(
            `SELECT * FROM telemetry_events
             WHERE session_id = ?
             ORDER BY
               CASE WHEN client_ts > 0 THEN client_ts ELSE CAST(strftime('%s', created_at) AS INTEGER) * 1000 END ASC,
               client_seq ASC,
               id ASC
             LIMIT 500`
          )
            .bind(session.id)
            .all<TelemetryEventRow>();

          const events = (eventsRes.results || []).map(serializeTelemetryEvent);
          let latestEvent: TelemetryEventDTO | null =
            events.length > 0 ? events[events.length - 1] : null;
          if (Number(session.event_count || 0) > events.length) {
            const latestRow = await env.DB.prepare(
              `SELECT * FROM telemetry_events
               WHERE session_id = ?
               ORDER BY
                 CASE WHEN client_ts > 0 THEN client_ts ELSE CAST(strftime('%s', created_at) AS INTEGER) * 1000 END DESC,
                 client_seq DESC,
                 id DESC
               LIMIT 1`
            )
              .bind(session.id)
              .first<TelemetryEventRow>();
            if (latestRow) {
              latestEvent = serializeTelemetryEvent(latestRow);
            }
          }
          const forensicSummary = computeSessionForensicSummary(session, events, latestEvent);

          return jsonResponse({
            session: {
              ...serializeSessionForClient(session, true),
              stage1PrototypeHtml: session.stage1_prototype_html,
            },
            messages: messages.map((m) => ({
              id: m.id,
              role: m.role,
              content: m.content,
              suggestedReplies: safeJsonArray(m.suggested_replies_json),
              createdAt: m.created_at,
            })),
            transactions: txRes.results || [],
            events,
            forensicSummary,
          });
        }

        if (path === '/api/admin/config' && method === 'PATCH') {
          const current = await getPlatformConfig(env.DB);
          const body = await readJsonBody<Partial<{
            commitment_fee: number;
            standard_anchor_fee: number;
            text_gate_enabled: boolean;
            audio_enabled: boolean;
            simulated_failure_enabled: boolean;
            audio_url: string;
            admin_whatsapp: string;
            lead_engineer_name: string;
            company_name: string;
            cac_number: string;
            scoping_model: string;
            preview_model: string;
            reasoning_effort: string;
            ai_mode: 'hybrid' | 'instant_only';
            korapay_public_key: string;
            fallback_bank_name: string;
            fallback_account_number: string;
            fallback_account_name: string;
            telegram_bot_token: string;
            telegram_chat_id: string;
          }>>(request);

          await env.DB.prepare(
            `UPDATE platform_config
             SET commitment_fee = ?,
                 standard_anchor_fee = ?,
                 text_gate_enabled = ?,
                 audio_enabled = ?,
                 simulated_failure_enabled = ?,
                 audio_url = ?,
                 admin_whatsapp = ?,
                 lead_engineer_name = ?,
                 company_name = ?,
                 cac_number = ?,
                 scoping_model = ?,
                 preview_model = ?,
                 reasoning_effort = ?,
                 ai_mode = ?,
                 korapay_public_key = ?,
                 fallback_bank_name = ?,
                 fallback_account_number = ?,
                 fallback_account_name = ?,
                 telegram_bot_token = ?,
                 telegram_chat_id = ?,
                 updated_at = datetime('now')
             WHERE id = 1`
          )
            .bind(
              Number(body.commitment_fee ?? current.commitment_fee) || 5000,
              Number(body.standard_anchor_fee ?? current.standard_anchor_fee) || 25000,
              body.text_gate_enabled !== undefined
                ? body.text_gate_enabled
                  ? 1
                  : 0
                : current.text_gate_enabled,
              body.audio_enabled !== undefined ? (body.audio_enabled ? 1 : 0) : current.audio_enabled,
              body.simulated_failure_enabled !== undefined
                ? body.simulated_failure_enabled
                  ? 1
                  : 0
                : current.simulated_failure_enabled,
              (body.audio_url ?? current.audio_url).trim() || '/audio/final-cta-ng.mp3',
              normalizeWaPhone(body.admin_whatsapp ?? current.admin_whatsapp) || '2347081912104',
              (body.lead_engineer_name ?? current.lead_engineer_name).trim(),
              (body.company_name ?? current.company_name).trim(),
              (body.cac_number ?? current.cac_number).trim(),
              (body.scoping_model ?? current.scoping_model).trim(),
              (body.preview_model ?? current.preview_model).trim(),
              (body.reasoning_effort ?? current.reasoning_effort).trim() || 'medium',
              body.ai_mode === 'instant_only'
                ? 'instant_only'
                : body.ai_mode === 'hybrid'
                ? 'hybrid'
                : current.ai_mode || 'hybrid',
              (body.korapay_public_key ?? current.korapay_public_key).trim(),
              (body.fallback_bank_name ?? current.fallback_bank_name).trim(),
              (body.fallback_account_number ?? current.fallback_account_number).trim(),
              (body.fallback_account_name ?? current.fallback_account_name).trim(),
              (body.telegram_bot_token ?? current.telegram_bot_token).trim(),
              (body.telegram_chat_id ?? current.telegram_chat_id).trim()
            )
            .run();

          const updated = await getPlatformConfig(env.DB);
          return jsonResponse({ config: updated, publicConfig: toPublicConfig(updated, env) });
        }

        if (path === '/api/admin/upload-audio' && method === 'POST') {
          const formData = await request.formData();
          const file = formData.get('audio');
          if (!(file instanceof File)) return errorResponse('Audio file is required');
          if (file.size === 0 || file.size > 15 * 1024 * 1024) {
            return errorResponse('Audio file must be between 1 byte and 15 MB');
          }

          const mime = file.type || 'audio/mpeg';
          const ext = mime.includes('wav') ? 'wav' : mime.includes('mp4') || mime.includes('m4a') ? 'm4a' : 'mp3';
          const filename = `custom-cta-${Date.now()}.${ext}`;
          const r2Key = `audio/${filename}`;

          await env.MEDIA_BUCKET.put(r2Key, await file.arrayBuffer(), {
            httpMetadata: { contentType: mime },
          });

          const audioUrl = `/api/media/${r2Key}`;
          await withAutoInit(env.DB, () =>
            env.DB.prepare(
              `UPDATE platform_config SET audio_url = ?, updated_at = datetime('now') WHERE id = 1`
            )
              .bind(audioUrl)
              .run()
          );

          return jsonResponse({ audioUrl });
        }

        const approveMatch = path.match(/^\/api\/admin\/sessions\/([^/]+)\/approve-payment$/);
        if (approveMatch && method === 'PATCH') {
          const id = decodeURIComponent(approveMatch[1]);
          const session = await findSessionByIdOrSlug(env.DB, id);
          if (!session) return errorResponse('Session not found', 404);

          await env.DB.prepare(
            `UPDATE project_sessions
             SET payment_status = 'paid',
                 paid_at = COALESCE(paid_at, datetime('now')),
                 updated_at = datetime('now')
             WHERE id = ?`
          )
            .bind(session.id)
            .run();

          const updated = await findSessionByIdOrSlug(env.DB, session.id);
          return jsonResponse({ session: updated ? serializeSessionForClient(updated, false) : null });
        }

        const genStage1Match = path.match(/^\/api\/admin\/sessions\/([^/]+)\/generate-stage1$/);
        if (genStage1Match && method === 'POST') {
          const id = decodeURIComponent(genStage1Match[1]);
          const session = await findSessionByIdOrSlug(env.DB, id);
          if (!session) return errorResponse('Session not found', 404);

          const body = await readJsonBody<{ engineerNotes?: string }>(request).catch(() => ({
            engineerNotes: '',
          }));
          const config = await getPlatformConfig(env.DB);
          const history = await getSessionMessages(env.DB, session.id);
          const spec = parseExtractedSpec(session.extracted_spec_json);

          const result = await generateStage1WorkingPrototype({
            apiKey: env.OPENROUTER_API_KEY,
            config,
            projectType: session.project_type,
            projectTitle: session.project_title || spec.businessName || 'Client Project',
            ownerName: session.owner_name || 'Client',
            history,
            spec,
            engineerNotes: body.engineerNotes || session.stage1_engineer_notes,
          });

          await env.DB.prepare(
            `UPDATE project_sessions
             SET stage1_prototype_html = ?,
                 stage1_engineer_notes = ?,
                 stage1_published = 1,
                 updated_at = datetime('now')
             WHERE id = ?`
          )
            .bind(result.html, body.engineerNotes || session.stage1_engineer_notes, session.id)
            .run();

          const updated = await findSessionByIdOrSlug(env.DB, session.id);
          return jsonResponse({
            session: updated ? serializeSessionForClient(updated, false) : null,
            stage1PrototypeHtml: result.html,
            usedFallback: result.usedFallback,
          });
        }

        const patchStage1Match = path.match(/^\/api\/admin\/sessions\/([^/]+)\/stage1$/);
        if (patchStage1Match && method === 'PATCH') {
          const id = decodeURIComponent(patchStage1Match[1]);
          const session = await findSessionByIdOrSlug(env.DB, id);
          if (!session) return errorResponse('Session not found', 404);

          const body = await readJsonBody<{
            stage1Published?: boolean;
            engineerNotes?: string;
            stage1Html?: string;
          }>(request);

          await env.DB.prepare(
            `UPDATE project_sessions
             SET stage1_published = ?,
                 stage1_engineer_notes = ?,
                 stage1_prototype_html = ?,
                 updated_at = datetime('now')
             WHERE id = ?`
          )
            .bind(
              body.stage1Published !== undefined
                ? body.stage1Published
                  ? 1
                  : 0
                : session.stage1_published,
              body.engineerNotes ?? session.stage1_engineer_notes,
              body.stage1Html ?? session.stage1_prototype_html,
              session.id
            )
            .run();

          const updated = await findSessionByIdOrSlug(env.DB, session.id);
          return jsonResponse({ session: updated ? serializeSessionForClient(updated, false) : null });
        }

        // Delete a specific session/user and all of its associated records + R2 proof image
        const deleteSessionMatch = path.match(/^\/api\/admin\/sessions\/([^/]+)$/);
        if (deleteSessionMatch && method === 'DELETE') {
          const id = decodeURIComponent(deleteSessionMatch[1]);
          const session = await findSessionByIdOrSlug(env.DB, id);
          if (!session) return errorResponse('Session not found', 404);

          let proofDeleted = false;
          if (session.proof_r2_key) {
            try {
              await env.MEDIA_BUCKET.delete(session.proof_r2_key);
              proofDeleted = true;
            } catch {
              // Non-fatal: still remove DB rows cleanly
            }
          }

          const results = await env.DB.batch([
            env.DB.prepare('DELETE FROM scoping_messages WHERE session_id = ?').bind(session.id),
            env.DB.prepare(
              `DELETE FROM telemetry_events
               WHERE session_id = ?
                  OR (session_id IS NULL AND ? != '' AND visitor_id = ?)`
            ).bind(session.id, session.visitor_id || '', session.visitor_id || ''),
            env.DB.prepare('DELETE FROM payment_transactions WHERE session_id = ?').bind(session.id),
            env.DB.prepare('DELETE FROM exit_inquiries WHERE session_id = ?').bind(session.id),
            env.DB.prepare('DELETE FROM project_sessions WHERE id = ?').bind(session.id),
          ]);

          return jsonResponse({
            ok: true,
            deletedSessionId: session.id,
            deletedReferenceCode: session.reference_code,
            deletedCounts: {
              messages: Number(results[0]?.meta?.changes || 0),
              telemetry: Number(results[1]?.meta?.changes || 0),
              payments: Number(results[2]?.meta?.changes || 0),
              exits: Number(results[3]?.meta?.changes || 0),
              sessions: Number(results[4]?.meta?.changes || 0),
              proofDeleted,
            },
          });
        }

        // Wipe ALL user-generated data (preserves platform_config and R2 audio/* assets)
        if (path === '/api/admin/data' && method === 'DELETE') {
          const body = await readJsonBody<{ confirm?: string }>(request).catch(() => ({
            confirm: '',
          }));
          if (body.confirm !== 'DELETE_ALL_USER_DATA') {
            return errorResponse('Confirmation token DELETE_ALL_USER_DATA is required', 400);
          }

          const proofKeys = new Set<string>();
          try {
            const rows = await env.DB.prepare(
              "SELECT proof_r2_key FROM project_sessions WHERE proof_r2_key != ''"
            ).all<{ proof_r2_key: string }>();
            for (const r of rows.results || []) {
              if (r.proof_r2_key) proofKeys.add(r.proof_r2_key);
            }
          } catch {
            // Continue with R2 prefix scan
          }

          let r2ProofsDeleted = 0;
          try {
            let cursor: string | undefined;
            do {
              const listed = await env.MEDIA_BUCKET.list({ prefix: 'proofs/', cursor });
              for (const obj of listed.objects || []) {
                proofKeys.add(obj.key);
              }
              cursor = listed.truncated ? listed.cursor : undefined;
            } while (cursor);

            const allKeys = Array.from(proofKeys);
            for (let i = 0; i < allKeys.length; i += 100) {
              const chunk = allKeys.slice(i, i + 100);
              await env.MEDIA_BUCKET.delete(chunk);
              r2ProofsDeleted += chunk.length;
            }
          } catch {
            // Non-fatal: still wipe D1 tables cleanly
          }

          const results = await env.DB.batch([
            env.DB.prepare('DELETE FROM telemetry_events'),
            env.DB.prepare('DELETE FROM exit_inquiries'),
            env.DB.prepare('DELETE FROM payment_transactions'),
            env.DB.prepare('DELETE FROM scoping_messages'),
            env.DB.prepare('DELETE FROM project_sessions'),
          ]);

          return jsonResponse({
            ok: true,
            deletedCounts: {
              telemetry: Number(results[0]?.meta?.changes || 0),
              exits: Number(results[1]?.meta?.changes || 0),
              payments: Number(results[2]?.meta?.changes || 0),
              messages: Number(results[3]?.meta?.changes || 0),
              sessions: Number(results[4]?.meta?.changes || 0),
              r2Proofs: r2ProofsDeleted,
            },
          });
        }
      }

      return errorResponse('API endpoint not found', 404);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Internal server error';
      console.error(JSON.stringify({ message: 'worker api error', path, error: msg }));
      return errorResponse(msg, msg === 'Invalid JSON payload' ? 400 : 500);
    }
  },
} satisfies WorkerHandler<AppEnv>;

function safeJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function safeJsonObject(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function serializeTelemetryEvent(row: TelemetryEventRow): TelemetryEventDTO {
  return {
    id: row.id,
    eventId: row.event_id || '',
    sessionId: row.session_id,
    visitorId: row.visitor_id || '',
    clientSeq: Number(row.client_seq || 0),
    clientTs: Number(row.client_ts || 0),
    actionName: row.action_name,
    category: row.category,
    step: row.step,
    meta: safeJsonObject(row.meta_json),
    createdAt: row.created_at,
  };
}

async function syncSessionTelemetryStats(
  db: AppEnv['DB'],
  sessionId: string,
  meta?: { visitorId?: string; deviceSummary?: string; referrerSource?: string }
): Promise<void> {
  const visitorId = meta?.visitorId || '';
  const deviceSummary = meta?.deviceSummary || '';
  const referrerSource = meta?.referrerSource || '';

  await db
    .prepare(
      `UPDATE project_sessions
       SET visitor_id = CASE WHEN visitor_id = '' AND ? != '' THEN ? ELSE visitor_id END,
           device_summary = CASE WHEN device_summary = '' AND ? != '' THEN ? ELSE device_summary END,
           referrer_source = CASE WHEN referrer_source = '' AND ? != '' THEN ? ELSE referrer_source END,
           event_count = (SELECT COUNT(*) FROM telemetry_events WHERE session_id = ?),
           last_event_name = COALESCE(
             (SELECT action_name FROM telemetry_events
              WHERE session_id = ?
              ORDER BY
                CASE WHEN client_ts > 0 THEN client_ts ELSE CAST(strftime('%s', created_at) AS INTEGER) * 1000 END DESC,
                client_seq DESC,
                id DESC
              LIMIT 1),
             last_event_name
           ),
           last_event_at = COALESCE(
             (SELECT COALESCE(
                CASE WHEN client_ts > 0 THEN datetime(client_ts / 1000, 'unixepoch') END,
                created_at
              )
              FROM telemetry_events
              WHERE session_id = ?
              ORDER BY
                CASE WHEN client_ts > 0 THEN client_ts ELSE CAST(strftime('%s', created_at) AS INTEGER) * 1000 END DESC,
                client_seq DESC,
                id DESC
              LIMIT 1),
             last_event_at
           )
       WHERE id = ?`
    )
    .bind(
      visitorId,
      visitorId,
      deviceSummary,
      deviceSummary,
      referrerSource,
      referrerSource,
      sessionId,
      sessionId,
      sessionId,
      sessionId
    )
    .run();
}

function getSessionStepRank(s: ReturnType<typeof serializeSessionForClient>): number {
  return Math.max(
    FUNNEL_STEP_RANK[s.maxVisitedStep] ?? 0,
    FUNNEL_STEP_RANK[s.funnelStep] ?? 0
  );
}

function computeFunnelDropoff(
  sessions: Array<ReturnType<typeof serializeSessionForClient>>
): FunnelDropoffStep[] {
  const total = sessions.length;
  const milestones: Array<{
    key: string;
    label: string;
    match: (s: ReturnType<typeof serializeSessionForClient>) => boolean;
  }> = [
    { key: 'scoping', label: 'Scoping Started', match: () => true },
    {
      key: 'preview_ready',
      label: 'Preview Generated',
      match: (s) => s.hasPreview || getSessionStepRank(s) >= FUNNEL_STEP_RANK.preview_ready,
    },
    {
      key: 'ownership_setup',
      label: 'Commitment Opened',
      match: (s) =>
        Boolean(s.ownershipMode) || getSessionStepRank(s) >= FUNNEL_STEP_RANK.ownership_setup,
    },
    {
      key: 'workspace_entry',
      label: 'Workspace Named',
      match: (s) => getSessionStepRank(s) >= FUNNEL_STEP_RANK.workspace_entry,
    },
    {
      key: 'notif_confirm',
      label: 'Contact Captured',
      match: (s) => s.contactCaptured || getSessionStepRank(s) >= FUNNEL_STEP_RANK.notif_confirm,
    },
    {
      key: 'launch_timeline',
      label: 'Timeline Selected',
      match: (s) =>
        Boolean(s.launchTimeline) || getSessionStepRank(s) >= FUNNEL_STEP_RANK.launch_timeline,
    },
    {
      key: 'budget_select',
      label: 'Budget Selected',
      match: (s) =>
        Boolean(s.budgetRange) || getSessionStepRank(s) >= FUNNEL_STEP_RANK.budget_select,
    },
    {
      key: 'final_commitment',
      label: 'Payment Screen',
      match: (s) =>
        s.paymentStatus !== 'unpaid' ||
        getSessionStepRank(s) >= FUNNEL_STEP_RANK.final_commitment,
    },
    {
      key: 'paid',
      label: 'Paid / Proof Sent',
      match: (s) =>
        s.paymentStatus === 'paid' ||
        s.paymentStatus === 'proof_uploaded' ||
        getSessionStepRank(s) >= FUNNEL_STEP_RANK.paid,
    },
  ];

  let prevCount = total;
  return milestones.map((m, idx) => {
    const count = sessions.filter(m.match).length;
    const percentOfTotal = total > 0 ? Math.round((count / total) * 100) : 0;
    const dropFromPrev = idx === 0 ? 0 : Math.max(0, prevCount - count);
    prevCount = count;
    return {
      key: m.key,
      label: m.label,
      count,
      percentOfTotal,
      dropFromPrev,
    };
  });
}

function getEventTimestampMs(ev: TelemetryEventDTO): number {
  if (ev.clientTs > 0) return ev.clientTs;
  const parsed = Date.parse(ev.createdAt);
  return Number.isFinite(parsed) ? parsed : 0;
}

function computeSessionForensicSummary(
  session: ProjectSessionRow,
  events: TelemetryEventDTO[],
  latestEventOverride?: TelemetryEventDTO | null
): SessionForensicSummary {
  let furthestStep = session.max_visited_step || session.funnel_step || 'entry';
  let bestRank = FUNNEL_STEP_RANK[furthestStep] ?? 0;

  let hardwareBackCount = 0;
  let uiBackCount = 0;
  let maxScrollDepth = 0;
  let maxAudioProgress = 0;
  let tabHiddenCount = 0;

  for (const ev of events) {
    const stepRank = FUNNEL_STEP_RANK[ev.step] ?? 0;
    if (stepRank > bestRank) {
      bestRank = stepRank;
      furthestStep = ev.step;
    }

    const action = ev.actionName.toLowerCase();
    if (
      action.includes('hardware_back') ||
      action.includes('popstate') ||
      action === 'browser_back'
    ) {
      hardwareBackCount += 1;
    } else if (
      action.includes('ui_back') ||
      action.includes('step_back') ||
      action === 'back_clicked'
    ) {
      uiBackCount += 1;
    }

    if (
      action === 'tab_hidden' ||
      action === 'visibility_hidden' ||
      action === 'page_hidden'
    ) {
      tabHiddenCount += 1;
    }

    const isScrollAction = action.includes('scroll');
    const scrollCandidate = Number(
      ev.meta.depthPct ??
        ev.meta.scrollDepth ??
        ev.meta.depth ??
        (isScrollAction ? (ev.meta.pct ?? ev.meta.percent) : 0) ??
        0
    );
    if (Number.isFinite(scrollCandidate) && scrollCandidate > maxScrollDepth) {
      maxScrollDepth = Math.min(100, Math.round(scrollCandidate));
    }

    const isAudioAction = action.includes('audio') || action.includes('voice_note');
    const audioCandidate =
      action === 'completed_voice_note'
        ? 100
        : Number(
            ev.meta.audioProgress ??
              ev.meta.progress ??
              (isAudioAction ? (ev.meta.pct ?? ev.meta.percent) : 0) ??
              0
          );
    if (Number.isFinite(audioCandidate) && audioCandidate > maxAudioProgress) {
      maxAudioProgress = Math.min(100, Math.round(audioCandidate));
    }
  }

  const firstTs = events.length > 0 ? getEventTimestampMs(events[0]) : 0;
  const lastEvent = latestEventOverride ?? (events.length > 0 ? events[events.length - 1] : null);
  if (lastEvent) {
    const latestStepRank = FUNNEL_STEP_RANK[lastEvent.step] ?? 0;
    if (latestStepRank > bestRank) {
      bestRank = latestStepRank;
      furthestStep = lastEvent.step;
    }
  }
  const lastTs = lastEvent ? getEventTimestampMs(lastEvent) : 0;
  const durationSeconds =
    firstTs > 0 && lastTs >= firstTs ? Math.round((lastTs - firstTs) / 1000) : 0;

  return {
    totalEvents: Math.max(events.length, Number(session.event_count || 0)),
    durationSeconds,
    furthestStep,
    lastActionName: lastEvent?.actionName || session.last_event_name || '',
    lastActionStep: lastEvent?.step || session.funnel_step || '',
    lastActionAt: lastEvent
      ? lastEvent.clientTs > 0
        ? new Date(lastEvent.clientTs).toISOString()
        : lastEvent.createdAt
      : session.last_event_at || null,
    hardwareBackCount,
    uiBackCount,
    maxScrollDepth,
    maxAudioProgress,
    tabHiddenCount,
  };
}
