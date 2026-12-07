-- Super admin manual government ID (IDs HyperVerge does not support).
--   source              'hyperverge' (default, every existing row) | 'admin_manual'
--   verified_by_user_id super admin who recorded the manual ID
--   verified_at         when they recorded it
--   admin_notes         optional notes typed by the super admin (the reason is in raw_response_json)
-- Additive; existing rows keep source = 'hyperverge'. A manual row has no hv_transaction_id.
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "source" text DEFAULT 'hyperverge' NOT NULL;
--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "verified_by_user_id" text;
--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "verified_at" timestamp;
--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "admin_notes" text;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "hyperverge_transactions" ADD CONSTRAINT "hyperverge_transactions_verified_by_user_id_users_id_fk" FOREIGN KEY ("verified_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
