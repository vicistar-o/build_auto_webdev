-- Migration 0004: Add Stage 4 launch timeline, budget range, and localized payment currency/amount
ALTER TABLE project_sessions ADD COLUMN launch_timeline TEXT NOT NULL DEFAULT '';
ALTER TABLE project_sessions ADD COLUMN budget_range TEXT NOT NULL DEFAULT '';
ALTER TABLE project_sessions ADD COLUMN payment_currency TEXT NOT NULL DEFAULT 'NGN';
ALTER TABLE project_sessions ADD COLUMN payment_amount INTEGER NOT NULL DEFAULT 0;
