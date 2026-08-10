CREATE TABLE IF NOT EXISTS "doconchain_sub_org_invites" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"sub_organization_uuid" text NOT NULL,
	"doconchain_organization_id" text NOT NULL,
	"name" text NOT NULL,
	"token" text NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"revoked_at" timestamp
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "doconchain_sub_org_invites_sub_organization_uuid_unique" ON "doconchain_sub_org_invites" ("sub_organization_uuid");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "doconchain_sub_org_invites_token_unique" ON "doconchain_sub_org_invites" ("token");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_sub_org_invites_token_idx" ON "doconchain_sub_org_invites" ("token");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_sub_org_invites_uuid_idx" ON "doconchain_sub_org_invites" ("sub_organization_uuid");
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "doconchain_sub_org_invites" ADD CONSTRAINT "doconchain_sub_org_invites_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
