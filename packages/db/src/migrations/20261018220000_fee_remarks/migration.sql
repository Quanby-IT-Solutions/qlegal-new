ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "fee_remarks" text;
--> statement-breakpoint
ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "fee_remarks" text;
--> statement-breakpoint
ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "fee_remarks" text;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_fee_remarks" text;
