-- Run in the QLegal Supabase project BEFORE deploying the updated QLegal backend.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
ALTER TABLE public.document_review_request_files ADD COLUMN IF NOT EXISTS dms_reference jsonb;
ALTER TABLE public.document_review_request_files ADD COLUMN IF NOT EXISTS dms_metadata jsonb;
ALTER TABLE public.document_review_requests
  ADD COLUMN IF NOT EXISTS dms_batch_id uuid,
  ADD COLUMN IF NOT EXISTS dms_submission_hash text;
CREATE UNIQUE INDEX IF NOT EXISTS document_review_requests_dms_batch_uidx
  ON public.document_review_requests (client_user_id, dms_batch_id);

COMMIT;
