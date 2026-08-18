ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "primary_color" text;--> statement-breakpoint
ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "accent_color" text;--> statement-breakpoint
ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "logo_file_object_id" text;--> statement-breakpoint
ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "firm_sub_org_id" text;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "firm_client_invites" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"sub_org_id" text NOT NULL,
	"email" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"accepted_at" timestamp,
	"user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_profiles_firm_sub_org_id_idx" ON "client_profiles" ("firm_sub_org_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "firm_client_invites_sub_org_id_idx" ON "firm_client_invites" ("sub_org_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "firm_client_invites_email_idx" ON "firm_client_invites" ("email");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "firm_client_invites_token_hash_unique" ON "firm_client_invites" ("token_hash");--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "sub_orgs" ADD CONSTRAINT "sub_orgs_logo_file_object_id_file_objects_id_fkey" FOREIGN KEY ("logo_file_object_id") REFERENCES "public"."file_objects"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "client_profiles" ADD CONSTRAINT "client_profiles_firm_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("firm_sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "firm_client_invites" ADD CONSTRAINT "firm_client_invites_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "firm_client_invites" ADD CONSTRAINT "firm_client_invites_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
