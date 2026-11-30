-- Fractional Qredits (e.g. 2.5 for OFW staff consultation promo) + staff booking columns.
ALTER TABLE "client_token_wallets"
	ALTER COLUMN "available_tokens" TYPE double precision USING "available_tokens"::double precision,
	ALTER COLUMN "token_debt" TYPE double precision USING "token_debt"::double precision,
	ALTER COLUMN "bonus_tokens" TYPE double precision USING "bonus_tokens"::double precision,
	ALTER COLUMN "purchased_tokens" TYPE double precision USING "purchased_tokens"::double precision,
	ALTER COLUMN "postpaid_unbilled_tokens" TYPE double precision USING "postpaid_unbilled_tokens"::double precision;
--> statement-breakpoint
ALTER TABLE "client_token_ledger"
	ALTER COLUMN "amount_tokens" TYPE double precision USING "amount_tokens"::double precision,
	ALTER COLUMN "balance_after_tokens" TYPE double precision USING "balance_after_tokens"::double precision,
	ALTER COLUMN "postpaid_tokens" TYPE double precision USING "postpaid_tokens"::double precision;
--> statement-breakpoint
ALTER TABLE "appointments"
	ADD COLUMN IF NOT EXISTS "scheduled_by_user_id" text,
	ADD COLUMN IF NOT EXISTS "qredit_time_multiplier" double precision,
	ADD COLUMN IF NOT EXISTS "client_is_in_philippines" boolean,
	ADD COLUMN IF NOT EXISTS "booking_source" text;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "appointments" ADD CONSTRAINT "appointments_scheduled_by_user_id_users_id_fkey" FOREIGN KEY ("scheduled_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "appointments_scheduled_by_user_id_idx" ON "appointments" ("scheduled_by_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "appointments_booking_source_idx" ON "appointments" ("booking_source");
