-- Adds ai_mode column ('hybrid' | 'instant_only') to platform_config for zero-AI failover/toggle
ALTER TABLE platform_config ADD COLUMN ai_mode TEXT NOT NULL DEFAULT 'hybrid';
