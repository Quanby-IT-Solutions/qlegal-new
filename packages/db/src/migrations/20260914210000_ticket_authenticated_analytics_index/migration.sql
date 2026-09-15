CREATE INDEX IF NOT EXISTS "tickets_authenticated_created_at_idx"
	ON "tickets" USING btree ("author_id", "created_at")
	WHERE "author_id" IS NOT NULL;
