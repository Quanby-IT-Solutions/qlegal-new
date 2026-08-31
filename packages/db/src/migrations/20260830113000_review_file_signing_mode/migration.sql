ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "signing_mode" text DEFAULT 'live' NOT NULL;
