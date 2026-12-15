-- Aliax Services Automated Funnel D1 Schema
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS platform_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  commitment_fee INTEGER NOT NULL DEFAULT 5000,
  standard_anchor_fee INTEGER NOT NULL DEFAULT 25000,
  text_gate_enabled INTEGER NOT NULL DEFAULT 0,
  audio_enabled INTEGER NOT NULL DEFAULT 1,
  simulated_failure_enabled INTEGER NOT NULL DEFAULT 0,
  audio_url TEXT NOT NULL DEFAULT '/audio/final-cta.mp3',
  admin_whatsapp TEXT NOT NULL DEFAULT '2347081912104',
  lead_engineer_name TEXT NOT NULL DEFAULT 'Victor Ogazie',
  company_name TEXT NOT NULL DEFAULT 'Aliax Services',
  cac_number TEXT NOT NULL DEFAULT 'BN 9763151',
  scoping_model TEXT NOT NULL DEFAULT 'google/gemini-3.8-flash',
  preview_model TEXT NOT NULL DEFAULT 'google/gemini-3.8-flash',
  reasoning_effort TEXT NOT NULL DEFAULT 'medium',
  korapay_public_key TEXT NOT NULL DEFAULT '',
  fallback_bank_name TEXT NOT NULL DEFAULT 'Access Bank',
  fallback_account_number TEXT NOT NULL DEFAULT '1483504360',
  fallback_account_name TEXT NOT NULL DEFAULT 'Victor Chiemerie Ogazie (Aliax Services)',
  telegram_bot_token TEXT NOT NULL DEFAULT '',
  telegram_chat_id TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO platform_config (id) VALUES (1);

CREATE TABLE IF NOT EXISTS project_sessions (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  project_type TEXT NOT NULL,
  sector_hint TEXT NOT NULL DEFAULT '',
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
  max_visited_step TEXT NOT NULL DEFAULT 'ownership_setup',
  audio_qualified INTEGER NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'unpaid',
  payment_channel TEXT NOT NULL DEFAULT '',
  amount_ngn INTEGER NOT NULL DEFAULT 5000,
  anchor_amount_ngn INTEGER NOT NULL DEFAULT 25000,
  korapay_reference TEXT NOT NULL DEFAULT '',
  proof_r2_key TEXT NOT NULL DEFAULT '',
  proof_mime_type TEXT NOT NULL DEFAULT '',
  stage1_prototype_html TEXT NOT NULL DEFAULT '',
  stage1_engineer_notes TEXT NOT NULL DEFAULT '',
  stage1_published INTEGER NOT NULL DEFAULT 0,
  paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_project_sessions_slug ON project_sessions(slug);
CREATE INDEX IF NOT EXISTS idx_project_sessions_status ON project_sessions(payment_status, contact_captured);
CREATE INDEX IF NOT EXISTS idx_project_sessions_created ON project_sessions(created_at DESC);

CREATE TABLE IF NOT EXISTS scoping_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  suggested_replies_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_scoping_messages_session ON scoping_messages(session_id, id);

CREATE TABLE IF NOT EXISTS payment_transactions (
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
);

CREATE INDEX IF NOT EXISTS idx_payment_tx_session ON payment_transactions(session_id);

CREATE TABLE IF NOT EXISTS exit_inquiries (
  id TEXT PRIMARY KEY,
  session_id TEXT,
  from_step TEXT NOT NULL,
  whatsapp_contact TEXT NOT NULL,
  question TEXT NOT NULL,
  price_seen INTEGER NOT NULL,
  anchor_price_seen INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_exit_inquiries_created ON exit_inquiries(created_at DESC);

CREATE TABLE IF NOT EXISTS telemetry_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT,
  action_name TEXT NOT NULL,
  category TEXT NOT NULL,
  step TEXT NOT NULL DEFAULT '',
  meta_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_telemetry_session ON telemetry_events(session_id, created_at);
