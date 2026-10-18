ALTER TABLE public.document_review_request_files
  ADD COLUMN IF NOT EXISTS document_key text,
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS public.document_review_file_versions (
  review_request_id text NOT NULL REFERENCES public.document_review_requests(id) ON DELETE CASCADE,
  document_key text NOT NULL,
  version integer NOT NULL,
  file_object_id text NOT NULL REFERENCES public.file_objects(id) ON DELETE RESTRICT,
  display_name text,
  uploaded_by_user_id text REFERENCES public.users(id) ON DELETE SET NULL,
  uploaded_by_role text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY (review_request_id, document_key, version)
);

CREATE INDEX IF NOT EXISTS document_review_file_versions_file_object_id_idx
  ON public.document_review_file_versions (file_object_id);
