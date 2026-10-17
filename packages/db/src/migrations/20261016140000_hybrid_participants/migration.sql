ALTER TABLE public.document_review_requests
  ADD COLUMN IF NOT EXISTS hybrid_participants jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS hybrid_setup_confirmed_at timestamp,
  ADD COLUMN IF NOT EXISTS hybrid_setup_locked_at timestamp;
