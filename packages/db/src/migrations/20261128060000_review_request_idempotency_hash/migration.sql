-- Mobile create replay protection, second half (QA D7): the hash of the request body the
-- Idempotency-Key was first used with. A resend under the same key with a different body is
-- refused (409) instead of being answered with the first request. Additive only; rows
-- without a key, and rows created before this column, keep a null hash.
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "idempotency_request_hash" text;
