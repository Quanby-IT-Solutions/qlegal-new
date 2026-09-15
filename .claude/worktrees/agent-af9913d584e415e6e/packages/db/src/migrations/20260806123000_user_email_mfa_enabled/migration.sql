ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email_mfa_enabled" boolean DEFAULT false NOT NULL;

DROP TABLE IF EXISTS "email_mfa_mode";
