CREATE TABLE IF NOT EXISTS "sub_org_admin_invites" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"sub_org_id" text NOT NULL,
	"email" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"accepted_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sub_org_admin_invites_user_id_unique" ON "sub_org_admin_invites" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sub_org_admin_invites_sub_org_id_idx" ON "sub_org_admin_invites" ("sub_org_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sub_org_admin_invites_email_idx" ON "sub_org_admin_invites" ("email");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sub_org_admin_invites_token_hash_unique" ON "sub_org_admin_invites" ("token_hash");
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "sub_org_admin_invites" ADD CONSTRAINT "sub_org_admin_invites_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "sub_org_admin_invites" ADD CONSTRAINT "sub_org_admin_invites_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
