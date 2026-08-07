CREATE TABLE IF NOT EXISTS "platform_module_flags" (
	"id" text PRIMARY KEY DEFAULT 'singleton' NOT NULL,
	"commission_applications_enabled" boolean DEFAULT false NOT NULL,
	"updated_by_user_id" text,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "platform_module_flags" ADD CONSTRAINT "platform_module_flags_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
INSERT INTO "platform_module_flags" ("id", "commission_applications_enabled", "updated_at")
VALUES ('singleton', false, now())
ON CONFLICT ("id") DO NOTHING;
