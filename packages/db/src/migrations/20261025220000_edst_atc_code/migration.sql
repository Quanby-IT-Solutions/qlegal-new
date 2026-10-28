ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "edst_atc_code" text;
--> statement-breakpoint
ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "edst_atc_code" text;
