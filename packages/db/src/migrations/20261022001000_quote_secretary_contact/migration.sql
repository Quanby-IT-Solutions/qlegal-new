ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "quote_secretary_name" text;
--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "quote_secretary_phone" text;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_secretary_name" text;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_secretary_phone" text;
--> statement-breakpoint
ALTER TABLE "document_review_offers" ADD COLUMN IF NOT EXISTS "quote_secretary_name" text;
--> statement-breakpoint
ALTER TABLE "document_review_offers" ADD COLUMN IF NOT EXISTS "quote_secretary_phone" text;
