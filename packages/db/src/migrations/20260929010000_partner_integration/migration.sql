ALTER TABLE "integration_api_keys" ADD COLUMN IF NOT EXISTS "redirect_uris" text[] DEFAULT ARRAY[]::text[] NOT NULL;
ALTER TABLE "integration_api_keys" ADD COLUMN IF NOT EXISTS "webhook_url" text;
ALTER TABLE "integration_api_keys" ADD COLUMN IF NOT EXISTS "webhook_secret_encrypted" text;

CREATE TABLE IF NOT EXISTS "integration_user_links" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"api_key_id" text NOT NULL REFERENCES "integration_api_keys"("id") ON DELETE CASCADE,
	"user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"token_hash" text NOT NULL UNIQUE,
	"token_prefix" text NOT NULL,
	"session_id" text REFERENCES "sessions"("id") ON DELETE SET NULL,
	"last_used_at" timestamp,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "integration_user_links_key_user_uidx" ON "integration_user_links" ("api_key_id", "user_id");
CREATE INDEX IF NOT EXISTS "integration_user_links_user_idx" ON "integration_user_links" ("user_id");

CREATE TABLE IF NOT EXISTS "integration_authorization_codes" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"api_key_id" text NOT NULL REFERENCES "integration_api_keys"("id") ON DELETE CASCADE,
	"user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"code_hash" text NOT NULL UNIQUE,
	"redirect_uri" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"used_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "integration_authorization_codes_expires_idx" ON "integration_authorization_codes" ("expires_at");

CREATE TABLE IF NOT EXISTS "integration_webhook_deliveries" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"api_key_id" text NOT NULL REFERENCES "integration_api_keys"("id") ON DELETE CASCADE,
	"user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
	"event" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp DEFAULT now() NOT NULL,
	"last_status_code" integer,
	"last_error" text,
	"delivered_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "integration_webhook_deliveries_due_idx" ON "integration_webhook_deliveries" ("status", "next_attempt_at");
CREATE INDEX IF NOT EXISTS "integration_webhook_deliveries_key_created_idx" ON "integration_webhook_deliveries" ("api_key_id", "created_at");

ALTER TABLE "integration_user_links" ADD COLUMN IF NOT EXISTS "source" text DEFAULT 'connect' NOT NULL;
ALTER TABLE "integration_user_links" ADD COLUMN IF NOT EXISTS "last_notified_identity_status" text;
ALTER TABLE "integration_webhook_deliveries" ADD COLUMN IF NOT EXISTS "payload_secret_encrypted" text;
