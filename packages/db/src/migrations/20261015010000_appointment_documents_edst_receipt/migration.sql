ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "edst_transaction_no" text;
--> statement-breakpoint
ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "edst_paid_at" timestamp;
--> statement-breakpoint
ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "edst_amount_centavos" integer;
--> statement-breakpoint
ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "edst_transaction_no" text;
--> statement-breakpoint
ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "edst_paid_at" timestamp;
--> statement-breakpoint
ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "edst_amount_centavos" integer;
