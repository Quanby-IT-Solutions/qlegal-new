CREATE TABLE IF NOT EXISTS "doconchain_sub_org_credentials" (
	"sub_organization_uuid" text PRIMARY KEY NOT NULL,
	"doconchain_organization_id" text,
	"name" text NOT NULL,
	"client_key" text NOT NULL,
	"client_secret_encrypted" text NOT NULL,
	"client_secret_last4" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "doconchain_sub_org_credentials"
	ADD COLUMN IF NOT EXISTS "client_secret_encrypted" text;
--> statement-breakpoint
ALTER TABLE "doconchain_sub_org_credentials"
	ADD COLUMN IF NOT EXISTS "client_secret_last4" text;
--> statement-breakpoint
DO $$
BEGIN
	IF EXISTS (
		SELECT 1
		FROM information_schema.columns
		WHERE table_name = 'doconchain_sub_org_credentials'
			AND column_name = 'client_secret'
	) THEN
		EXECUTE '
			UPDATE "doconchain_sub_org_credentials"
			SET
				"client_secret_encrypted" = COALESCE("client_secret_encrypted", "client_secret"),
				"client_secret_last4" = COALESCE("client_secret_last4", RIGHT("client_secret", 4)),
				"updated_at" = now()
			WHERE "client_secret" IS NOT NULL
				AND ("client_secret_encrypted" IS NULL OR "client_secret_last4" IS NULL)
		';
	END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1
		FROM "doconchain_sub_org_credentials"
		WHERE "client_secret_encrypted" IS NULL
	) THEN
		ALTER TABLE "doconchain_sub_org_credentials"
			ALTER COLUMN "client_secret_encrypted" SET NOT NULL;
	END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_sub_org_credentials_name_idx"
	ON "doconchain_sub_org_credentials" ("name");

-- Legacy plaintext rows are copied into client_secret_encrypted so the backend can
-- envelope-encrypt them in place the next time they are listed or revealed.
