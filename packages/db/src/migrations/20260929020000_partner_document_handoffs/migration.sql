ALTER TABLE "integration_api_keys" ADD COLUMN IF NOT EXISTS "document_return_url" text;
ALTER TABLE "integration_api_keys" ADD COLUMN IF NOT EXISTS "document_return_api_key_encrypted" text;

CREATE TABLE IF NOT EXISTS "partner_document_handoffs" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"api_key_id" text NOT NULL REFERENCES "integration_api_keys"("id") ON DELETE CASCADE,
	"external_document_id" text NOT NULL,
	"title" text NOT NULL,
	"note" text,
	"session_mode" text DEFAULT 'remote' NOT NULL,
	"token_hash" text NOT NULL UNIQUE,
	"staged_s3_key" text NOT NULL,
	"file_name" text NOT NULL,
	"mime" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"expires_at" timestamp NOT NULL,
	"claimed_by_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
	"claimed_at" timestamp,
	"file_object_id" text REFERENCES "file_objects"("id") ON DELETE SET NULL,
	"review_request_id" text REFERENCES "document_review_requests"("id") ON DELETE SET NULL,
	"notarized_file_object_id" text REFERENCES "file_objects"("id") ON DELETE SET NULL,
	"notarized_at" timestamp,
	"return_status" text DEFAULT 'not_ready' NOT NULL,
	"return_attempts" integer DEFAULT 0 NOT NULL,
	"next_return_at" timestamp,
	"last_return_status_code" integer,
	"last_return_error" text,
	"returned_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "partner_document_handoffs_key_external_idx" ON "partner_document_handoffs" ("api_key_id", "external_document_id");
CREATE INDEX IF NOT EXISTS "partner_document_handoffs_file_object_idx" ON "partner_document_handoffs" ("file_object_id");
CREATE INDEX IF NOT EXISTS "partner_document_handoffs_return_due_idx" ON "partner_document_handoffs" ("return_status", "next_return_at");
