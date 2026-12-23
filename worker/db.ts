import type { D1Database } from '@cloudflare/workers-types';
import type {
  AdminFlag,
  AppEnv,
  ExtractedSpec,
  PlatformConfigRow,
  PreviewBlueprint,
  ProjectSessionRow,
  PublicPlatformConfig,
  ScopingMessageRow,
} from './types';

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS platform_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    commitment_fee INTEGER NOT NULL DEFAULT 5000,
    standard_anchor_fee INTEGER NOT NULL DEFAULT 25000,
    text_gate_enabled INTEGER NOT NULL DEFAULT 0,
    audio_enabled INTEGER NOT NULL DEFAULT 1,
    simulated_failure_enabled INTEGER NOT NULL DEFAULT 0,
    audio_url TEXT NOT NULL DEFAULT '/audio/final-cta-ng.mp3',
    admin_whatsapp TEXT NOT NULL DEFAULT '2347081912104',
    lead_engineer_name TEXT NOT NULL DEFAULT 'Victor Ogazie',
    company_name TEXT NOT NULL DEFAULT 'Aliax Services',
    cac_number TEXT NOT NULL DEFAULT 'BN 9763151',
    scoping_model TEXT NOT NULL DEFAULT 'openai/gpt-oss-20b',
    preview_model TEXT NOT NULL DEFAULT 'openai/gpt-oss-20b',
    reasoning_effort TEXT NOT NULL DEFAULT 'medium',
    ai_mode TEXT NOT NULL DEFAULT 'hybrid',
    korapay_public_key TEXT NOT NULL DEFAULT '',
    fallback_bank_name TEXT NOT NULL DEFAULT 'Access Bank',
    fallback_account_number TEXT NOT NULL DEFAULT '1483504360',
    fallback_account_name TEXT NOT NULL DEFAULT 'Victor Chiemerie Ogazie (Aliax Services)',
    telegram_bot_token TEXT NOT NULL DEFAULT '',
    telegram_chat_id TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `INSERT OR IGNORE INTO platform_config (id) VALUES (1)`,
  `CREATE TABLE IF NOT EXISTS project_sessions (
    id TEXT PRIMARY KEY,
    reference_code TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    project_type TEXT NOT NULL,
    sector_hint TEXT NOT NULL DEFAULT '',
    visitor_country TEXT NOT NULL DEFAULT 'NG',
    turn_count INTEGER NOT NULL DEFAULT 0,
    readiness_percent INTEGER NOT NULL DEFAULT 15,
    is_ready_for_preview INTEGER NOT NULL DEFAULT 0,
    extracted_spec_json TEXT NOT NULL DEFAULT '{}',
    preview_html TEXT NOT NULL DEFAULT '',
    preview_generation_count INTEGER NOT NULL DEFAULT 0,
    triggered_feature TEXT NOT NULL DEFAULT '',
    ownership_mode TEXT,
    project_title TEXT NOT NULL DEFAULT '',
    owner_name TEXT NOT NULL DEFAULT '',
    notif_method TEXT NOT NULL DEFAULT 'whatsapp',
    notif_contact TEXT NOT NULL DEFAULT '',
    notif_display TEXT NOT NULL DEFAULT '',
    derived_email TEXT NOT NULL DEFAULT '',
    contact_captured INTEGER NOT NULL DEFAULT 0,
    funnel_step TEXT NOT NULL DEFAULT 'entry',
    max_visited_step TEXT NOT NULL DEFAULT 'scoping',
    launch_timeline TEXT NOT NULL DEFAULT '',
    budget_range TEXT NOT NULL DEFAULT '',
    audio_qualified INTEGER NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL DEFAULT 'unpaid',
    payment_channel TEXT NOT NULL DEFAULT '',
    payment_currency TEXT NOT NULL DEFAULT 'NGN',
    payment_amount INTEGER NOT NULL DEFAULT 0,
    amount_ngn INTEGER NOT NULL DEFAULT 5000,
    anchor_amount_ngn INTEGER NOT NULL DEFAULT 25000,
    korapay_reference TEXT NOT NULL DEFAULT '',
    proof_r2_key TEXT NOT NULL DEFAULT '',
    proof_mime_type TEXT NOT NULL DEFAULT '',
    stage1_prototype_html TEXT NOT NULL DEFAULT '',
    stage1_engineer_notes TEXT NOT NULL DEFAULT '',
    stage1_published INTEGER NOT NULL DEFAULT 0,
    visitor_id TEXT NOT NULL DEFAULT '',
    device_summary TEXT NOT NULL DEFAULT '',
    referrer_source TEXT NOT NULL DEFAULT '',
    admin_flag TEXT NOT NULL DEFAULT '',
    admin_notes TEXT NOT NULL DEFAULT '',
    last_event_name TEXT NOT NULL DEFAULT '',
    last_event_at TEXT,
    event_count INTEGER NOT NULL DEFAULT 0,
    paid_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_project_sessions_slug ON project_sessions(slug)`,
  `CREATE INDEX IF NOT EXISTS idx_project_sessions_status ON project_sessions(payment_status, contact_captured)`,
  `CREATE INDEX IF NOT EXISTS idx_project_sessions_created ON project_sessions(created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS scoping_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    suggested_replies_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_scoping_messages_session ON scoping_messages(session_id, id)`,
  `CREATE TABLE IF NOT EXISTS payment_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    reference TEXT NOT NULL UNIQUE,
    amount_ngn INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'NGN',
    status TEXT NOT NULL DEFAULT 'initialized',
    channel TEXT NOT NULL DEFAULT 'bank_transfer',
    raw_payload_json TEXT NOT NULL DEFAULT '{}',
    verified_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_payment_tx_session ON payment_transactions(session_id)`,
  `CREATE TABLE IF NOT EXISTS exit_inquiries (
    id TEXT PRIMARY KEY,
    session_id TEXT,
    from_step TEXT NOT NULL,
    whatsapp_contact TEXT NOT NULL,
    question TEXT NOT NULL,
    price_seen INTEGER NOT NULL,
    anchor_price_seen INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_exit_inquiries_created ON exit_inquiries(created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS telemetry_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id TEXT NOT NULL DEFAULT '',
    session_id TEXT,
    visitor_id TEXT NOT NULL DEFAULT '',
    client_seq INTEGER NOT NULL DEFAULT 0,
    client_ts INTEGER NOT NULL DEFAULT 0,
    action_name TEXT NOT NULL,
    category TEXT NOT NULL,
    step TEXT NOT NULL DEFAULT '',
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_telemetry_session ON telemetry_events(session_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_telemetry_visitor ON telemetry_events(visitor_id, client_ts, client_seq)`,
  `CREATE INDEX IF NOT EXISTS idx_telemetry_session_order ON telemetry_events(session_id, client_ts, client_seq, id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_telemetry_event_id_uniq ON telemetry_events(event_id) WHERE event_id != ''`,
];

const PROJECT_SESSIONS_MIGRATIONS: Array<{ column: string; ddl: string }> = [
  {
    column: 'visitor_country',
    ddl: "ALTER TABLE project_sessions ADD COLUMN visitor_country TEXT NOT NULL DEFAULT 'NG'",
  },
  {
    column: 'launch_timeline',
    ddl: "ALTER TABLE project_sessions ADD COLUMN launch_timeline TEXT NOT NULL DEFAULT ''",
  },
  {
    column: 'budget_range',
    ddl: "ALTER TABLE project_sessions ADD COLUMN budget_range TEXT NOT NULL DEFAULT ''",
  },
  {
    column: 'payment_currency',
    ddl: "ALTER TABLE project_sessions ADD COLUMN payment_currency TEXT NOT NULL DEFAULT 'NGN'",
  },
  {
    column: 'payment_amount',
    ddl: 'ALTER TABLE project_sessions ADD COLUMN payment_amount INTEGER NOT NULL DEFAULT 0',
  },
  {
    column: 'visitor_id',
    ddl: "ALTER TABLE project_sessions ADD COLUMN visitor_id TEXT NOT NULL DEFAULT ''",
  },
  {
    column: 'device_summary',
    ddl: "ALTER TABLE project_sessions ADD COLUMN device_summary TEXT NOT NULL DEFAULT ''",
  },
  {
    column: 'referrer_source',
    ddl: "ALTER TABLE project_sessions ADD COLUMN referrer_source TEXT NOT NULL DEFAULT ''",
  },
  {
    column: 'admin_flag',
    ddl: "ALTER TABLE project_sessions ADD COLUMN admin_flag TEXT NOT NULL DEFAULT ''",
  },
  {
    column: 'admin_notes',
    ddl: "ALTER TABLE project_sessions ADD COLUMN admin_notes TEXT NOT NULL DEFAULT ''",
  },
  {
    column: 'last_event_name',
    ddl: "ALTER TABLE project_sessions ADD COLUMN last_event_name TEXT NOT NULL DEFAULT ''",
  },
  {
    column: 'last_event_at',
    ddl: 'ALTER TABLE project_sessions ADD COLUMN last_event_at TEXT',
  },
  {
    column: 'event_count',
    ddl: 'ALTER TABLE project_sessions ADD COLUMN event_count INTEGER NOT NULL DEFAULT 0',
  },
];

const TELEMETRY_EVENTS_MIGRATIONS: Array<{ column: string; ddl: string }> = [
  {
    column: 'event_id',
    ddl: "ALTER TABLE telemetry_events ADD COLUMN event_id TEXT NOT NULL DEFAULT ''",
  },
  {
    column: 'visitor_id',
    ddl: "ALTER TABLE telemetry_events ADD COLUMN visitor_id TEXT NOT NULL DEFAULT ''",
  },
  {
    column: 'client_seq',
    ddl: 'ALTER TABLE telemetry_events ADD COLUMN client_seq INTEGER NOT NULL DEFAULT 0',
  },
  {
    column: 'client_ts',
    ddl: 'ALTER TABLE telemetry_events ADD COLUMN client_ts INTEGER NOT NULL DEFAULT 0',
  },
];

const TELEMETRY_EVENTS_INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_telemetry_visitor ON telemetry_events(visitor_id, client_ts, client_seq)',
  'CREATE INDEX IF NOT EXISTS idx_telemetry_session_order ON telemetry_events(session_id, client_ts, client_seq, id)',
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_telemetry_event_id_uniq ON telemetry_events(event_id) WHERE event_id != ''",
];

async function ensureTelemetryEventsColumns(db: D1Database): Promise<void> {
  for (const mig of TELEMETRY_EVENTS_MIGRATIONS) {
    try {
      await db.prepare(`SELECT ${mig.column} FROM telemetry_events LIMIT 1`).first();
    } catch {
      await db.prepare(mig.ddl).run();
    }
  }
  for (const idxSql of TELEMETRY_EVENTS_INDEXES) {
    try {
      await db.prepare(idxSql).run();
    } catch {
      // Ignore if index creation races or cannot be applied
    }
  }
}

async function ensureProjectSessionsColumns(db: D1Database): Promise<void> {
  for (const mig of PROJECT_SESSIONS_MIGRATIONS) {
    try {
      await db.prepare(`SELECT ${mig.column} FROM project_sessions LIMIT 1`).first();
    } catch {
      await db.prepare(mig.ddl).run();
    }
  }
}

const LEGACY_DEFAULT_WA = '2349037' + '430356';

let dbSchemaReady = false;
let dbInitPromise: Promise<void> | null = null;

async function ensurePlatformConfigDefaults(db: D1Database): Promise<void> {
  await db
    .prepare(
      "UPDATE platform_config SET admin_whatsapp = '2347081912104' WHERE id = 1 AND admin_whatsapp = ?"
    )
    .bind(LEGACY_DEFAULT_WA)
    .run();
}

export async function ensureMaxVisitedStepCleanup(db: D1Database): Promise<void> {
  await db
    .prepare(
      `UPDATE project_sessions
       SET max_visited_step = CASE WHEN preview_html != '' THEN 'preview_ready' ELSE 'scoping' END
       WHERE max_visited_step = 'ownership_setup'
         AND (ownership_mode IS NULL OR ownership_mode = '')
         AND owner_name = ''
         AND contact_captured = 0
         AND funnel_step IN ('entry', 'scoping', 'preview_ready')`
    )
    .run();
}

async function runDbInitialization(db: D1Database): Promise<void> {
  try {
    const [cfgRes] = await db.batch([
      db.prepare('SELECT id, ai_mode FROM platform_config WHERE id = 1'),
      db.prepare(
        `SELECT visitor_country, launch_timeline, budget_range, payment_currency, payment_amount,
                visitor_id, device_summary, referrer_source, admin_flag, admin_notes,
                last_event_name, last_event_at, event_count
         FROM project_sessions LIMIT 0`
      ),
      db.prepare('SELECT event_id, visitor_id, client_seq, client_ts FROM telemetry_events LIMIT 0'),
    ]);
    if ((cfgRes.results?.length ?? 0) > 0) {
      await ensurePlatformConfigDefaults(db);
      await ensureMaxVisitedStepCleanup(db);
      dbSchemaReady = true;
      return;
    }
  } catch {
    // Either fresh DB or missing column(s) — fall through to targeted migration / full schema
  }

  try {
    const existing = await db.prepare('SELECT id FROM platform_config WHERE id = 1').first();
    if (existing) {
      try {
        await db.prepare('SELECT ai_mode FROM platform_config LIMIT 1').first();
      } catch {
        await db
          .prepare("ALTER TABLE platform_config ADD COLUMN ai_mode TEXT NOT NULL DEFAULT 'hybrid'")
          .run();
      }
      await ensureProjectSessionsColumns(db);
      await ensureTelemetryEventsColumns(db);
      await ensurePlatformConfigDefaults(db);
      await ensureMaxVisitedStepCleanup(db);
      dbSchemaReady = true;
      return;
    }
  } catch {
    // Fresh DB — run full schema batch below
  }

  await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
  dbSchemaReady = true;
}

export async function ensureDbInitialized(db: D1Database, force = false): Promise<void> {
  if (dbSchemaReady && !force) return;
  if (dbInitPromise && !force) {
    await dbInitPromise;
    return;
  }
  const run = runDbInitialization(db).finally(() => {
    if (dbInitPromise === run) {
      dbInitPromise = null;
    }
  });
  dbInitPromise = run;
  await run;
}

export async function withAutoInit<T>(db: D1Database, fn: () => Promise<T>): Promise<T> {
  if (!dbSchemaReady) {
    await ensureDbInitialized(db);
  }
  try {
    return await fn();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/no such (?:table|column)/i.test(msg)) {
      dbSchemaReady = false;
      await ensureDbInitialized(db, true);
      return await fn();
    }
    throw err;
  }
}

export async function getPlatformConfig(db: D1Database): Promise<PlatformConfigRow> {
  return withAutoInit(db, async () => {
    const row = await db
      .prepare('SELECT * FROM platform_config WHERE id = 1')
      .first<PlatformConfigRow>();
    if (!row) {
      await db.prepare('INSERT OR IGNORE INTO platform_config (id) VALUES (1)').run();
      const inserted = await db
        .prepare('SELECT * FROM platform_config WHERE id = 1')
        .first<PlatformConfigRow>();
      if (!inserted) {
        throw new Error('Failed to load platform_config row');
      }
      return inserted;
    }
    return row;
  });
}

export function toPublicConfig(row: PlatformConfigRow, env: AppEnv): PublicPlatformConfig {
  const effectiveKoraPubKey = (row.korapay_public_key || env.KORAPAY_PUBLIC_KEY || '').trim();
  const hasSecret = Boolean((env.KORAPAY_SECRET_KEY || '').trim());
  return {
    commitmentFee: row.commitment_fee,
    standardAnchorFee: row.standard_anchor_fee,
    textGateEnabled: Boolean(row.text_gate_enabled),
    audioEnabled: Boolean(row.audio_enabled),
    simulatedFailureEnabled: Boolean(row.simulated_failure_enabled),
    audioUrl: row.audio_url || '/audio/final-cta-ng.mp3',
    adminWhatsapp: row.admin_whatsapp || '2347081912104',
    leadEngineerName: row.lead_engineer_name || 'Victor Ogazie',
    companyName: row.company_name || 'Aliax Services',
    cacNumber: row.cac_number || 'BN 9763151',
    korapayPublicKey: effectiveKoraPubKey,
    hasLiveKorapayKey: Boolean(effectiveKoraPubKey && hasSecret),
    aiUpdatesAvailable: row.ai_mode !== 'instant_only' && Boolean(env.OPENROUTER_API_KEY?.trim()),
    fallbackBankName: row.fallback_bank_name,
    fallbackAccountNumber: row.fallback_account_number,
    fallbackAccountName: row.fallback_account_name,
  };
}

export function parseExtractedSpec(raw: string): ExtractedSpec {
  const fallback: ExtractedSpec = {
    businessName: '',
    projectTitle: '',
    industry: 'Custom Business Software',
    coreSummary: '',
    targetUsers: 'Customers & Business Administrator',
    platforms: 'Mobile & Web Portal',
    keyModules: [],
    scopeAssuranceBadge: 'Full Custom Modules & Admin Controls Included',
    nigerianOperationalNotes: [],
  };
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<ExtractedSpec>;
    return {
      businessName: typeof parsed.businessName === 'string' ? parsed.businessName : '',
      projectTitle: typeof parsed.projectTitle === 'string' ? parsed.projectTitle : '',
      industry: typeof parsed.industry === 'string' && parsed.industry ? parsed.industry : fallback.industry,
      coreSummary: typeof parsed.coreSummary === 'string' ? parsed.coreSummary : '',
      targetUsers:
        typeof parsed.targetUsers === 'string' && parsed.targetUsers ? parsed.targetUsers : fallback.targetUsers,
      platforms: typeof parsed.platforms === 'string' && parsed.platforms ? parsed.platforms : fallback.platforms,
      keyModules: Array.isArray(parsed.keyModules) ? parsed.keyModules.filter((v) => typeof v === 'string') : [],
      scopeAssuranceBadge:
        typeof parsed.scopeAssuranceBadge === 'string' && parsed.scopeAssuranceBadge
          ? parsed.scopeAssuranceBadge
          : fallback.scopeAssuranceBadge,
      nigerianOperationalNotes: Array.isArray(parsed.nigerianOperationalNotes)
        ? parsed.nigerianOperationalNotes.filter((v) => typeof v === 'string')
        : [],
      scopingPillars:
        parsed.scopingPillars && typeof parsed.scopingPillars === 'object'
          ? {
              idea: Boolean(parsed.scopingPillars.idea),
              actions: Boolean(parsed.scopingPillars.actions),
              access: Boolean(parsed.scopingPillars.access),
              name: Boolean(parsed.scopingPillars.name),
            }
          : undefined,
      scopingSource: parsed.scopingSource === 'ai' ? 'ai' : undefined,
      scopingTrack:
        parsed.scopingTrack === 'audit_nda'
          ? 'audit_nda'
          : parsed.scopingTrack === 'new_build'
          ? 'new_build'
          : undefined,
      paymentPref:
        parsed.paymentPref === 'online_paystack' ||
        parsed.paymentPref === 'bank_transfer' ||
        parsed.paymentPref === 'no_payment' ||
        parsed.paymentPref === 'pins_only'
          ? parsed.paymentPref
          : undefined,
      pickNameForMe: typeof parsed.pickNameForMe === 'boolean' ? parsed.pickNameForMe : undefined,
    };
  } catch {
    return fallback;
  }
}

export async function findSessionByIdOrSlug(
  db: D1Database,
  idOrSlug: string
): Promise<ProjectSessionRow | null> {
  return withAutoInit(db, () =>
    db
      .prepare('SELECT * FROM project_sessions WHERE id = ? OR slug = ? OR reference_code = ? LIMIT 1')
      .bind(idOrSlug, idOrSlug, idOrSlug.toUpperCase())
      .first<ProjectSessionRow>()
  );
}

export async function getSessionMessages(
  db: D1Database,
  sessionId: string
): Promise<ScopingMessageRow[]> {
  const res = await db
    .prepare('SELECT * FROM scoping_messages WHERE session_id = ? ORDER BY id ASC')
    .bind(sessionId)
    .all<ScopingMessageRow>();
  return res.results || [];
}

export function parsePreviewBlueprint(raw: string): PreviewBlueprint | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<PreviewBlueprint>;
    if (
      parsed &&
      parsed.__type === 'aliax_preview_blueprint_v1' &&
      Array.isArray(parsed.views) &&
      parsed.views.length > 0
    ) {
      return parsed as PreviewBlueprint;
    }
    return null;
  } catch {
    return null;
  }
}

export function serializeSessionForClient(row: ProjectSessionRow, includePreviewHtml = true) {
  const blueprint = includePreviewHtml ? parsePreviewBlueprint(row.preview_html) : null;
  return {
    id: row.id,
    referenceCode: row.reference_code,
    slug: row.slug,
    projectType: row.project_type,
    sectorHint: row.sector_hint,
    visitorCountry: (row.visitor_country || 'NG').toUpperCase(),
    turnCount: row.turn_count,
    readinessPercent: row.readiness_percent,
    isReadyForPreview: Boolean(row.is_ready_for_preview),
    extractedSpec: parseExtractedSpec(row.extracted_spec_json),
    previewHtml: includePreviewHtml && !blueprint ? row.preview_html : '',
    previewBlueprint: blueprint,
    hasPreview: Boolean(row.preview_html),
    previewGenerationCount: row.preview_generation_count,
    triggeredFeature: row.triggered_feature,
    ownershipMode: row.ownership_mode,
    projectTitle: row.project_title,
    ownerName: row.owner_name,
    notifMethod: row.notif_method,
    notifContact: row.notif_contact,
    notifDisplay: row.notif_display,
    derivedEmail: row.derived_email,
    contactCaptured: Boolean(row.contact_captured),
    funnelStep: row.funnel_step,
    maxVisitedStep: row.max_visited_step,
    launchTimeline: row.launch_timeline || '',
    budgetRange: row.budget_range || '',
    audioQualified: Boolean(row.audio_qualified),
    paymentStatus: row.payment_status,
    paymentChannel: row.payment_channel,
    paymentCurrency: (row.payment_currency || 'NGN').toUpperCase(),
    paymentAmount:
      row.payment_amount && row.payment_amount > 0 ? row.payment_amount : row.amount_ngn,
    amountNgn: row.amount_ngn,
    anchorAmountNgn: row.anchor_amount_ngn,
    korapayReference: row.korapay_reference,
    proofUrl: row.proof_r2_key ? `/api/media/${row.proof_r2_key}` : '',
    stage1Published: Boolean(row.stage1_published),
    hasStage1Prototype: Boolean(row.stage1_prototype_html),
    stage1EngineerNotes: row.stage1_engineer_notes,
    paidAt: row.paid_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    visitorId: row.visitor_id || '',
    deviceSummary: row.device_summary || '',
    referrerSource: row.referrer_source || '',
    adminFlag: (row.admin_flag || '') as AdminFlag,
    adminNotes: row.admin_notes || '',
    lastEventName: row.last_event_name || '',
    lastEventAt: row.last_event_at || null,
    eventCount: Number(row.event_count || 0),
  };
}
