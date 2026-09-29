ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "identity_reverify_reason" text;

ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "identity_reverify_reason" text;
