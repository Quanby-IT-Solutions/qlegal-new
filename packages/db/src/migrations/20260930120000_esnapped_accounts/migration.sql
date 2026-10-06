-- Per-ENP e-Snapped merchant API credentials (secrets envelope-encrypted with DATA_ENCRYPTION_KEY)

CREATE TABLE IF NOT EXISTS "esnapped_accounts" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"enp_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"username" text NOT NULL,
	"password_encrypted" text NOT NULL,
	"hmac_secret_encrypted" text NOT NULL,
	"status" text DEFAULT 'connected' NOT NULL,
	"verified_at" timestamp,
	"last_error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);

CREATE UNIQUE INDEX IF NOT EXISTS "esnapped_accounts_enp_user_active_uidx"
	ON "esnapped_accounts" ("enp_user_id")
	WHERE "deleted_at" IS NULL;
