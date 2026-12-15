-- Migration 0005: Forensic telemetry ordering/deduplication & admin user management
ALTER TABLE telemetry_events ADD COLUMN event_id TEXT NOT NULL DEFAULT '';
ALTER TABLE telemetry_events ADD COLUMN visitor_id TEXT NOT NULL DEFAULT '';
ALTER TABLE telemetry_events ADD COLUMN client_seq INTEGER NOT NULL DEFAULT 0;
ALTER TABLE telemetry_events ADD COLUMN client_ts INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_telemetry_visitor ON telemetry_events(visitor_id, client_ts, client_seq);
CREATE INDEX IF NOT EXISTS idx_telemetry_session_order ON telemetry_events(session_id, client_ts, client_seq, id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_telemetry_event_id_uniq ON telemetry_events(event_id) WHERE event_id != '';

ALTER TABLE project_sessions ADD COLUMN visitor_id TEXT NOT NULL DEFAULT '';
ALTER TABLE project_sessions ADD COLUMN device_summary TEXT NOT NULL DEFAULT '';
ALTER TABLE project_sessions ADD COLUMN referrer_source TEXT NOT NULL DEFAULT '';
ALTER TABLE project_sessions ADD COLUMN admin_flag TEXT NOT NULL DEFAULT '';
ALTER TABLE project_sessions ADD COLUMN admin_notes TEXT NOT NULL DEFAULT '';
ALTER TABLE project_sessions ADD COLUMN last_event_name TEXT NOT NULL DEFAULT '';
ALTER TABLE project_sessions ADD COLUMN last_event_at TEXT;
ALTER TABLE project_sessions ADD COLUMN event_count INTEGER NOT NULL DEFAULT 0;
