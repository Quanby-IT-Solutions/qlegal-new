ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "expected_session_signer_count" integer DEFAULT 2 NOT NULL;
