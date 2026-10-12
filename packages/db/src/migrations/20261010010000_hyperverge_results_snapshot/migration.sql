ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "hv_results_json" jsonb;
--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "hv_results_fetched_at" timestamp;
