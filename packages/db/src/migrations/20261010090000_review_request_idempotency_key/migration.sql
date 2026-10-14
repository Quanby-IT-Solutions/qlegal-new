ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "idempotency_key" text;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "document_review_requests_client_idempotency_key_uidx" ON "document_review_requests" USING btree ("client_user_id","idempotency_key") WHERE "document_review_requests"."idempotency_key" is not null;
