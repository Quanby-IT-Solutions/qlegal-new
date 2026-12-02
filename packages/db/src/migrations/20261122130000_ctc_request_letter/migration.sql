-- RON-127: the Copy Request letter a principal e-signs when submitting a Certified True Copy.
ALTER TABLE "document_review_request_files"
	ADD COLUMN IF NOT EXISTS "ctc_request_letter" jsonb;
