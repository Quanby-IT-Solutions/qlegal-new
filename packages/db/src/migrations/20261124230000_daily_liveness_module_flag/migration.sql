-- Superadmin toggle: when true, verified ENP/client users must pass once-per-day HyperVerge liveness.
ALTER TABLE "platform_module_flags"
	ADD COLUMN IF NOT EXISTS "daily_liveness_enabled" boolean DEFAULT false NOT NULL;
