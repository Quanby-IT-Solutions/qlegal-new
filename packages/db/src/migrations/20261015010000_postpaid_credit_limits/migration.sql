ALTER TABLE "platform_module_flags" ADD COLUMN IF NOT EXISTS "postpaid_default_credit_limit_tokens" integer DEFAULT 1000 NOT NULL;
--> statement-breakpoint
ALTER TABLE "client_token_wallets" ADD COLUMN IF NOT EXISTS "postpaid_credit_limit_tokens" integer;
--> statement-breakpoint
ALTER TABLE "client_token_wallets" ADD COLUMN IF NOT EXISTS "postpaid_limit_warned_at" timestamp;
