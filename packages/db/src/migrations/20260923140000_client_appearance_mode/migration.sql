ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "client_appearance_mode" text;
--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "client_appearance_mode" text;
