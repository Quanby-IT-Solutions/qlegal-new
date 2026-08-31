ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "expected_session_signer_count" integer DEFAULT 2 NOT NULL;
