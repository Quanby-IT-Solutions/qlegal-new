-- Superadmin toggle: when true, ENPs are limited to 3 concurrent open-pool approvals.
ALTER TABLE "platform_module_flags"
	ADD COLUMN IF NOT EXISTS "enp_approve_limit_enabled" boolean DEFAULT false NOT NULL;
