ALTER TABLE "platform_module_flags" ADD COLUMN IF NOT EXISTS "notarize_enabled" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "platform_module_flags" ADD COLUMN IF NOT EXISTS "appointments_enabled" boolean DEFAULT false NOT NULL;
