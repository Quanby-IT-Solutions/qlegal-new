ALTER TABLE "document_review_requests"
ADD COLUMN IF NOT EXISTS "session_signer_roles" jsonb NOT NULL DEFAULT '["enp","principal"]'::jsonb;

ALTER TABLE "document_review_request_files"
ADD COLUMN IF NOT EXISTS "session_signer_roles" jsonb NOT NULL DEFAULT '["enp","principal"]'::jsonb;

ALTER TABLE "appointments"
ADD COLUMN IF NOT EXISTS "session_signer_roles" jsonb NOT NULL DEFAULT '["enp","principal"]'::jsonb;

ALTER TABLE "appointment_documents"
ADD COLUMN IF NOT EXISTS "session_signer_roles" jsonb NOT NULL DEFAULT '["enp","principal"]'::jsonb;
