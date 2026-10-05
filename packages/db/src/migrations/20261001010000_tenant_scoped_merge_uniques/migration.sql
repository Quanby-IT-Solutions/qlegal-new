ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_email_key";
CREATE UNIQUE INDEX IF NOT EXISTS "users_platform_email_uidx" ON "users" ("platform_id", lower("email"));

ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "platform_id" text;
UPDATE "accounts" a
SET "platform_id" = u."platform_id"
FROM "users" u
WHERE a."user_id" = u."id" AND a."platform_id" IS NULL;
ALTER TABLE "accounts" DROP CONSTRAINT IF EXISTS "accounts_pkey";
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_pkey" PRIMARY KEY ("platform_id", "provider_id", "account_id");
CREATE INDEX IF NOT EXISTS "accounts_platform_id_idx" ON "accounts" ("platform_id");

ALTER TABLE "enp_profiles" DROP CONSTRAINT IF EXISTS "enp_profiles_certificate_id_key";
CREATE UNIQUE INDEX IF NOT EXISTS "enp_profiles_platform_certificate_id_uidx"
ON "enp_profiles" ("platform_id", "certificate_id")
WHERE "certificate_id" IS NOT NULL;

ALTER TABLE "dm_conversations" ADD COLUMN IF NOT EXISTS "platform_id" text;
UPDATE "dm_conversations" d
SET "platform_id" = u."platform_id"
FROM "users" u
WHERE d."low_user_id" = u."id" AND d."platform_id" IS NULL;
ALTER TABLE "dm_conversations" DROP CONSTRAINT IF EXISTS "dm_conversations_conv_key_key";
CREATE INDEX IF NOT EXISTS "dm_conversations_platform_id_idx" ON "dm_conversations" ("platform_id");
CREATE UNIQUE INDEX IF NOT EXISTS "dm_conversations_platform_conv_key_uidx"
ON "dm_conversations" ("platform_id", "conv_key");

ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "platform_id" text;
UPDATE "hyperverge_transactions" h
SET "platform_id" = u."platform_id"
FROM "users" u
WHERE h."user_id" = u."id" AND h."platform_id" IS NULL;
ALTER TABLE "hyperverge_transactions" DROP CONSTRAINT IF EXISTS "hyperverge_transactions_hv_transaction_id_key";
CREATE INDEX IF NOT EXISTS "hyperverge_transactions_platform_id_idx" ON "hyperverge_transactions" ("platform_id");
CREATE UNIQUE INDEX IF NOT EXISTS "hyperverge_transactions_platform_hv_transaction_uidx"
ON "hyperverge_transactions" ("platform_id", "hv_transaction_id")
WHERE "hv_transaction_id" IS NOT NULL;

ALTER TABLE "onboarding_partners" ADD COLUMN IF NOT EXISTS "platform_id" text;
UPDATE "onboarding_partners" SET "platform_id" = 'qlegal' WHERE "platform_id" IS NULL;
DROP INDEX IF EXISTS "onboarding_partners_slug_unique";
DROP INDEX IF EXISTS "onboarding_partners_join_token_unique";
CREATE INDEX IF NOT EXISTS "onboarding_partners_platform_id_idx" ON "onboarding_partners" ("platform_id");
CREATE UNIQUE INDEX IF NOT EXISTS "onboarding_partners_platform_slug_uidx"
ON "onboarding_partners" ("platform_id", "slug");
CREATE UNIQUE INDEX IF NOT EXISTS "onboarding_partners_platform_join_token_uidx"
ON "onboarding_partners" ("platform_id", "join_token");

ALTER TABLE "doconchain_api_tokens" ADD COLUMN IF NOT EXISTS "platform_id" text;
UPDATE "doconchain_api_tokens" SET "platform_id" = 'qlegal' WHERE "platform_id" IS NULL;
DROP INDEX IF EXISTS "doconchain_api_tokens_email_client_fp_uidx";
CREATE INDEX IF NOT EXISTS "doconchain_api_tokens_platform_id_idx" ON "doconchain_api_tokens" ("platform_id");
CREATE UNIQUE INDEX IF NOT EXISTS "doconchain_api_tokens_platform_email_client_fp_uidx"
ON "doconchain_api_tokens" ("platform_id", "email", "client_key_fingerprint");

DROP INDEX IF EXISTS "client_token_ledger_appt_user_type_uidx";
CREATE UNIQUE INDEX IF NOT EXISTS "client_token_ledger_appt_user_type_uidx"
ON "client_token_ledger" ("appointment_id", "user_id", "entry_type")
WHERE "appointment_id" IS NOT NULL
AND "entry_type" IN ('session_fee', 'session_liveness', 'session_documents', 'session_livekit', 'session_kyc');

DO $$
BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'accounts_platform_id_platforms_id_fk' AND conrelid = 'public.accounts'::regclass) THEN
		ALTER TABLE "accounts" ADD CONSTRAINT "accounts_platform_id_platforms_id_fk" FOREIGN KEY ("platform_id") REFERENCES "platforms"("id") ON DELETE RESTRICT;
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'onboarding_partners_platform_id_platforms_id_fk' AND conrelid = 'public.onboarding_partners'::regclass) THEN
		ALTER TABLE "onboarding_partners" ADD CONSTRAINT "onboarding_partners_platform_id_platforms_id_fk" FOREIGN KEY ("platform_id") REFERENCES "platforms"("id") ON DELETE RESTRICT;
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'doconchain_api_tokens_platform_id_platforms_id_fk' AND conrelid = 'public.doconchain_api_tokens'::regclass) THEN
		ALTER TABLE "doconchain_api_tokens" ADD CONSTRAINT "doconchain_api_tokens_platform_id_platforms_id_fk" FOREIGN KEY ("platform_id") REFERENCES "platforms"("id") ON DELETE RESTRICT;
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hyperverge_transactions_platform_id_platforms_id_fk' AND conrelid = 'public.hyperverge_transactions'::regclass) THEN
		ALTER TABLE "hyperverge_transactions" ADD CONSTRAINT "hyperverge_transactions_platform_id_platforms_id_fk" FOREIGN KEY ("platform_id") REFERENCES "platforms"("id") ON DELETE RESTRICT;
	END IF;
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dm_conversations_platform_id_platforms_id_fk' AND conrelid = 'public.dm_conversations'::regclass) THEN
		ALTER TABLE "dm_conversations" ADD CONSTRAINT "dm_conversations_platform_id_platforms_id_fk" FOREIGN KEY ("platform_id") REFERENCES "platforms"("id") ON DELETE RESTRICT;
	END IF;
END $$;
