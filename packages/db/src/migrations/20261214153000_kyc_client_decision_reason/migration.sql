-- Client-safe KYC decision codes and the Postgres claim the auto-sync uses.
-- Additive and nullable so the previous backend keeps running during blue/green.
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "decision_reason" text;
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "decision_reason_source" text;
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "decision_at" timestamp;
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "auto_sync_attempts" integer;
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "auto_sync_next_at" timestamp;
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "auto_sync_claimed_at" timestamp;
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "kyc_under_review_notified_at" timestamp;
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "kyc_declined_notified_at" timestamp;
ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "identity_decline_reason" text;
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "identity_decline_reason" text;
CREATE INDEX IF NOT EXISTS "hyperverge_transactions_auto_sync_due_idx" ON "hyperverge_transactions" USING btree ("auto_sync_next_at");
