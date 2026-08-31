ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "expected_session_signer_count" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "expected_session_signer_count" integer DEFAULT 2 NOT NULL;
