-- Per-ENP PayMongo child accounts (Quanby is the parent). When an ENP is linked, quote
-- checkouts are created with the Account-ID header so payments settle to the ENP's child account.
-- Webhook secrets of per-child webhooks are envelope-encrypted with DATA_ENCRYPTION_KEY.
-- Additive only: new table + indexes.

CREATE TABLE IF NOT EXISTS "paymongo_child_accounts" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"enp_user_id" text NOT NULL,
	CONSTRAINT "paymongo_child_accounts_enp_user_id_users_id_fkey"
		FOREIGN KEY ("enp_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action,
	"child_account_id" text NOT NULL,
	"trade_name" text,
	"activation_status" text,
	"status" text DEFAULT 'linked' NOT NULL,
	"linked_at" timestamp DEFAULT now() NOT NULL,
	"linked_by_user_id" text,
	"link_source" text DEFAULT 'enp' NOT NULL,
	"verified_at" timestamp,
	"last_error" text,
	"webhook_id" text,
	"webhook_secret_encrypted" text,
	"webhook_registered_at" timestamp,
	"webhook_error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);

CREATE UNIQUE INDEX IF NOT EXISTS "paymongo_child_accounts_enp_user_active_uidx"
	ON "paymongo_child_accounts" ("enp_user_id")
	WHERE "deleted_at" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "paymongo_child_accounts_child_active_uidx"
	ON "paymongo_child_accounts" ("child_account_id")
	WHERE "deleted_at" IS NULL;
