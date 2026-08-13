ALTER TABLE "doconchain_sub_org_invites" ADD COLUMN IF NOT EXISTS "qlegal_sub_org_id" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "doconchain_sub_org_invite_claims" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"invite_id" text NOT NULL,
	"email" text NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"user_id" text,
	"doconchain_joined_at" timestamp NOT NULL,
	"claimed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_sub_org_invites_qlegal_sub_org_idx" ON "doconchain_sub_org_invites" ("qlegal_sub_org_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_sub_org_invite_claims_invite_idx" ON "doconchain_sub_org_invite_claims" ("invite_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_sub_org_invite_claims_email_idx" ON "doconchain_sub_org_invite_claims" ("email");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_sub_org_invite_claims_user_idx" ON "doconchain_sub_org_invite_claims" ("user_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "doconchain_sub_org_invite_claims_invite_email_unique" ON "doconchain_sub_org_invite_claims" ("invite_id", "email");
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "doconchain_sub_org_invites" ADD CONSTRAINT "doconchain_sub_org_invites_qlegal_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("qlegal_sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "doconchain_sub_org_invite_claims" ADD CONSTRAINT "doconchain_sub_org_invite_claims_invite_id_doconchain_sub_org_invites_id_fkey" FOREIGN KEY ("invite_id") REFERENCES "public"."doconchain_sub_org_invites"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "doconchain_sub_org_invite_claims" ADD CONSTRAINT "doconchain_sub_org_invite_claims_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
