ALTER TABLE "document_review_requests"
  ADD COLUMN IF NOT EXISTS "quote_client_time_decision" text,
  ADD COLUMN IF NOT EXISTS "quote_reviewer_proposed_slot" timestamp;

ALTER TABLE "document_review_request_files"
  ADD COLUMN IF NOT EXISTS "client_document_type" text,
  ADD COLUMN IF NOT EXISTS "client_signing_mode" text,
  ADD COLUMN IF NOT EXISTS "document_type_confirmed_at" timestamp,
  ADD COLUMN IF NOT EXISTS "signing_status_confirmed_at" timestamp;

UPDATE "document_review_request_files"
SET "client_document_type" = "document_type",
    "client_signing_mode" = "signing_mode"
WHERE "client_document_type" IS NULL
  AND "client_signing_mode" IS NULL;
