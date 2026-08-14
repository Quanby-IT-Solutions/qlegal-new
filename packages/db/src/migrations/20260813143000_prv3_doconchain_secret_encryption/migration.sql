CREATE TABLE IF NOT EXISTS "doconchain_sub_org_credentials" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"doconchain_sub_org_id" text NOT NULL,
	"doconchain_sub_org_uuid" text,
	"name" text,
	"client_id" text,
	"client_key" text,
	"client_secret_encrypted" text NOT NULL,
	"client_secret_last4" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "doconchain_sub_org_credentials_doconchain_sub_org_id_unique" UNIQUE("doconchain_sub_org_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_sub_org_credentials_sub_org_id_idx" ON "doconchain_sub_org_credentials" ("doconchain_sub_org_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_sub_org_credentials_sub_org_uuid_idx" ON "doconchain_sub_org_credentials" ("doconchain_sub_org_uuid");

-- Existing schema revisions did not persist DocOnChain sub-org client secrets locally.
-- If a legacy plaintext value is found in client_secret_encrypted, the backend reveal path
-- re-encrypts it in place with DATA_ENCRYPTION_KEY before returning the secret.
