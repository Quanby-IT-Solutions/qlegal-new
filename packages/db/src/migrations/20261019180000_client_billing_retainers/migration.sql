CREATE TABLE IF NOT EXISTS "client_billing_retainers" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"account_id" text NOT NULL,
	"monthly_amount_php" integer NOT NULL,
	"coverage" text NOT NULL,
	"starts_at" timestamp NOT NULL,
	"ends_at" timestamp,
	"status" text DEFAULT 'active' NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "client_billing_retainers_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "client_billing_accounts"("id") ON DELETE CASCADE,
	CONSTRAINT "client_billing_retainers_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_billing_retainers_account_idx" ON "client_billing_retainers" ("account_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_retainers_one_active_uidx" ON "client_billing_retainers" ("account_id") WHERE "status" = 'active';
--> statement-breakpoint
ALTER TABLE "client_billing_charges" ADD COLUMN IF NOT EXISTS "retainer_id" text;
--> statement-breakpoint
ALTER TABLE "client_billing_charges" ADD COLUMN IF NOT EXISTS "retainer_period_start" timestamp;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "client_billing_charges" ADD CONSTRAINT "client_billing_charges_retainer_id_fkey" FOREIGN KEY ("retainer_id") REFERENCES "client_billing_retainers"("id") ON DELETE SET NULL;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_charges_retainer_period_uidx" ON "client_billing_charges" ("retainer_id", "retainer_period_start") WHERE "retainer_id" IS NOT NULL AND "retainer_period_start" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_charges_account_retainer_period_uidx" ON "client_billing_charges" ("account_id", "retainer_period_start") WHERE "retainer_period_start" IS NOT NULL;
