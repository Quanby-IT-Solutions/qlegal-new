ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "quote_external_paid_fee_php" integer;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_external_paid_fee_php" integer;
