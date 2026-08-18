ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "edst_count" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "edst_count" integer DEFAULT 0 NOT NULL;
