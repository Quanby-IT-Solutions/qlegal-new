-- T-014: enterprise-admin link invites (a parent enterprise invites a root enterprise to sit under it).
CREATE TABLE IF NOT EXISTS "enterprise_link_invites" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"parent_sub_org_id" text NOT NULL,
	"child_sub_org_id" text,
	"invitee_email" text NOT NULL,
	"token_hash" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"requested_by_user_id" text,
	"decided_by_user_id" text,
	"decided_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enterprise_link_invites" ADD CONSTRAINT "enterprise_link_invites_parent_sub_org_id_sub_orgs_id_fk" FOREIGN KEY ("parent_sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enterprise_link_invites" ADD CONSTRAINT "enterprise_link_invites_child_sub_org_id_sub_orgs_id_fk" FOREIGN KEY ("child_sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enterprise_link_invites" ADD CONSTRAINT "enterprise_link_invites_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enterprise_link_invites" ADD CONSTRAINT "enterprise_link_invites_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "enterprise_link_invites_token_hash_unique" ON "enterprise_link_invites" USING btree ("token_hash");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enterprise_link_invites_parent_sub_org_id_idx" ON "enterprise_link_invites" USING btree ("parent_sub_org_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enterprise_link_invites_child_sub_org_id_idx" ON "enterprise_link_invites" USING btree ("child_sub_org_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "enterprise_link_invites_pending_parent_email_uidx" ON "enterprise_link_invites" USING btree ("parent_sub_org_id", lower("invitee_email")) WHERE "status" = 'pending';
