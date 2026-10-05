ALTER TABLE "platform_module_flags" ADD COLUMN IF NOT EXISTS "email_mfa_default_enabled" boolean DEFAULT true NOT NULL;
