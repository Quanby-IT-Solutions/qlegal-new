ALTER TABLE "platform_module_flags" ALTER COLUMN "postpaid_billing_enabled" SET DEFAULT true;
--> statement-breakpoint
UPDATE "platform_module_flags" SET "postpaid_billing_enabled" = true, "updated_at" = now() WHERE "postpaid_billing_enabled" = false;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_token_ledger_signup_bonus_forfeit_uidx" ON "client_token_ledger" ("user_id") WHERE "entry_type" = 'signup_bonus_forfeit';
