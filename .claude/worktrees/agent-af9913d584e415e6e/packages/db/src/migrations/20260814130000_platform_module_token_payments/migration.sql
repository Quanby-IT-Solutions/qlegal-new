ALTER TABLE "platform_module_flags" ADD COLUMN IF NOT EXISTS "token_purchase_enabled" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "platform_module_flags" ADD COLUMN IF NOT EXISTS "payments_enabled" boolean DEFAULT false NOT NULL;
