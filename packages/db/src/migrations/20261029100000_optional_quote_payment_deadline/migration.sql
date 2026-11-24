-- Optional ENP-set payment deadline. Null means the quote stays open.
ALTER TABLE "appointments"
	ADD COLUMN IF NOT EXISTS "quote_expires_at" timestamp;

ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "quote_expires_at" timestamp;
