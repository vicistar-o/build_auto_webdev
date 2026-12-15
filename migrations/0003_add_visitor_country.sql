-- Migration 0003: Track visitor country from Cloudflare request.cf for geo-aware scoping & blueprints
ALTER TABLE project_sessions ADD COLUMN visitor_country TEXT NOT NULL DEFAULT 'NG';
