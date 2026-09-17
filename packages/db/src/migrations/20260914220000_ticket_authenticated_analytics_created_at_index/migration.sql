DROP INDEX IF EXISTS "tickets_authenticated_created_at_idx";

CREATE INDEX "tickets_authenticated_created_at_idx"
	ON "tickets" USING btree ("created_at")
	WHERE "author_id" IS NOT NULL;
