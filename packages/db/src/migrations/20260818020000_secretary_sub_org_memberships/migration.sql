CREATE TABLE IF NOT EXISTS "secretary_sub_org_memberships" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"secretary_user_id" text NOT NULL,
	"sub_org_id" text NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "secretary_sub_org_memberships_secretary_sub_org_unique" ON "secretary_sub_org_memberships" ("secretary_user_id", "sub_org_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "secretary_sub_org_memberships_secretary_idx" ON "secretary_sub_org_memberships" ("secretary_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "secretary_sub_org_memberships_sub_org_idx" ON "secretary_sub_org_memberships" ("sub_org_id");
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "secretary_sub_org_memberships" ADD CONSTRAINT "secretary_sub_org_memberships_secretary_user_id_users_id_fkey" FOREIGN KEY ("secretary_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "secretary_sub_org_memberships" ADD CONSTRAINT "secretary_sub_org_memberships_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "secretary_sub_org_memberships" ADD CONSTRAINT "secretary_sub_org_memberships_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
