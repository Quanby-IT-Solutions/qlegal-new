ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "id_image_back_file_id" text;--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "ocr_json" jsonb;--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "kyc_artifacts_synced_at" timestamp;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "hyperverge_transactions" ADD CONSTRAINT "hyperverge_transactions_id_image_back_file_id_file_objects_id_fkey" FOREIGN KEY ("id_image_back_file_id") REFERENCES "public"."file_objects"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
