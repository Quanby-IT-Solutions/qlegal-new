-- Open-pool Available Documents retention: completeness reminder stamp + lookup index.
ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "open_pool_completeness_reminder_sent_at" timestamp;

CREATE INDEX IF NOT EXISTS "document_review_requests_open_pool_retention_idx"
	ON "document_review_requests" ("status", "enp_user_id", "created_at");
