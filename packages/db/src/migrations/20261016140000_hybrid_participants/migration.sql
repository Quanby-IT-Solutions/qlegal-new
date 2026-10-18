ALTER TABLE public.document_review_requests
  ADD COLUMN IF NOT EXISTS hybrid_participants jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS hybrid_setup_confirmed_at timestamp,
  ADD COLUMN IF NOT EXISTS hybrid_setup_locked_at timestamp;

CREATE INDEX IF NOT EXISTS document_review_requests_quote_appointment_id_idx ON public.document_review_requests (quote_appointment_id);
CREATE INDEX IF NOT EXISTS document_review_requests_approved_appointment_id_idx ON public.document_review_requests (approved_appointment_id);
