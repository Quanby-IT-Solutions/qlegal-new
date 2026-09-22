-- Per-request document upload limit (15MB free; paid raise to 25/50).
ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "upload_limit_mb" integer DEFAULT 15 NOT NULL;
