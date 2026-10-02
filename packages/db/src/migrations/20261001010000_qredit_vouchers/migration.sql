CREATE TABLE IF NOT EXISTS "qredit_vouchers" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"code" text NOT NULL,
	"qredits" integer NOT NULL,
	"batch_id" text NOT NULL,
	"label" text,
	"created_by_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
	"redeemed_by_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
	"redeemed_at" timestamp,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "qredit_vouchers_code_uidx" ON "qredit_vouchers" USING btree ("code");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "qredit_vouchers_batch_id_idx" ON "qredit_vouchers" USING btree ("batch_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "qredit_vouchers_created_at_idx" ON "qredit_vouchers" USING btree ("created_at");
