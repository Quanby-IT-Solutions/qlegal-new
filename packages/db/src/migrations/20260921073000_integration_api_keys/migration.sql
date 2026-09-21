CREATE TABLE IF NOT EXISTS "integration_api_keys" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"name" text NOT NULL,
	"key_prefix" text NOT NULL,
	"key_hash" text NOT NULL,
	"scopes" text[] DEFAULT ARRAY['enps:read']::text[] NOT NULL,
	"created_by_user_id" text,
	"last_used_at" timestamp,
	"expires_at" timestamp,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
 ALTER TABLE "integration_api_keys" ADD CONSTRAINT "integration_api_keys_created_by_user_id_users_id_fk"
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "integration_api_keys_key_hash_unique"
	ON "integration_api_keys" USING btree ("key_hash");

CREATE INDEX IF NOT EXISTS "integration_api_keys_key_prefix_idx"
	ON "integration_api_keys" USING btree ("key_prefix");

CREATE INDEX IF NOT EXISTS "integration_api_keys_revoked_at_idx"
	ON "integration_api_keys" USING btree ("revoked_at");
