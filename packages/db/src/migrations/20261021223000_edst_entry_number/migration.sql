ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "edst_entry_number" text;
--> statement-breakpoint
ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "edst_entry_number" text;
