-- Superadmin toggle: when false, new AltPayNet checkouts are rejected.
ALTER TABLE "platform_module_flags"
	ADD COLUMN IF NOT EXISTS "altpaynet_enabled" boolean DEFAULT true NOT NULL;
