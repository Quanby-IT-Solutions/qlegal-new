-- Run in the QLegal project's Supabase SQL Editor, using the postgres role.
-- Adds the per-file DMS record/document/request reference only.
-- Matches migration 20261016110000_document_review_dms_reference.
-- Safe to rerun; existing rows and PDF files are preserved.
-- Batch submission and automatic DMS version promotion are separate changes.

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.document_review_request_files
    ADD COLUMN IF NOT EXISTS dms_reference jsonb;

-- Fail instead of reporting success if an existing column has the wrong type.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'document_review_request_files'
          AND column_name = 'dms_reference'
          AND data_type = 'jsonb'
    ) THEN
        RAISE EXCEPTION 'Expected public.document_review_request_files.dms_reference to be jsonb';
    END IF;
END;
$$;

COMMIT;

-- Expected result: dms_reference | jsonb | YES
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'document_review_request_files'
  AND column_name = 'dms_reference';
