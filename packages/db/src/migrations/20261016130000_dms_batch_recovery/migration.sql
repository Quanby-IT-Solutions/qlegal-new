ALTER TABLE public.document_review_requests
  ADD COLUMN IF NOT EXISTS dms_batch_id uuid,
  ADD COLUMN IF NOT EXISTS dms_submission_hash text;
ALTER TABLE public.document_review_request_files
  ADD COLUMN IF NOT EXISTS dms_metadata jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS document_review_requests_dms_batch_uidx
  ON public.document_review_requests (client_user_id, dms_batch_id);
