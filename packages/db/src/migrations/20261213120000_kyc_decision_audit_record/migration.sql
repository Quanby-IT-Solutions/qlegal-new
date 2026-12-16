-- KYC decision audit record. Additive only: nullable columns and a new archive table.
-- Existing rows stay valid. Nothing here deletes or rewrites stored KYC data.
-- `hv_results_json` remains a cache. Permanent Results payloads go in
-- `hyperverge_kyc_result_archives` and are inserted, never updated.

ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "face_match_score" text;
--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "liveness_score" text;
--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "id_type" text;
--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "decision_reason" text;
--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "kyc_audit_recorded_at" timestamp;
--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "kyc_retention_until" timestamp;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hyperverge_kyc_result_archives" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"hyperverge_transaction_id" text NOT NULL,
	"decision_key" text NOT NULL,
	"application_status" text,
	"raw_result_json" jsonb NOT NULL,
	"recorded_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "hyperverge_kyc_result_archives"
		ADD CONSTRAINT "hv_kyc_result_archives_txn_id_fkey"
		FOREIGN KEY ("hyperverge_transaction_id") REFERENCES "public"."hyperverge_transactions"("id")
		ON DELETE restrict ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hyperverge_kyc_result_archives_decision_uidx"
	ON "hyperverge_kyc_result_archives" USING btree ("hyperverge_transaction_id", "decision_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hyperverge_kyc_result_archives_txn_idx"
	ON "hyperverge_kyc_result_archives" USING btree ("hyperverge_transaction_id", "recorded_at");
