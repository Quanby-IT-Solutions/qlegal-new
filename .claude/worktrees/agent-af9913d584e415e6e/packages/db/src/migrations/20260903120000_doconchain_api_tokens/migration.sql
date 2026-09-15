CREATE TABLE IF NOT EXISTS "doconchain_api_tokens" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"email" text NOT NULL,
	"client_key_fingerprint" text NOT NULL,
	"token_encrypted" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "doconchain_api_tokens_email_client_fp_uidx"
	ON "doconchain_api_tokens" USING btree ("email", "client_key_fingerprint");

CREATE INDEX IF NOT EXISTS "doconchain_api_tokens_expires_at_idx"
	ON "doconchain_api_tokens" USING btree ("expires_at");
