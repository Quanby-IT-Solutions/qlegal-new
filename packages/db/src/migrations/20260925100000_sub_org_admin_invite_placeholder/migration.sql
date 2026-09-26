-- Placeholder admin emails: allow invites without a users row until signup.
ALTER TABLE "sub_org_admin_invites" ADD COLUMN IF NOT EXISTS "admin_name" text;--> statement-breakpoint

ALTER TABLE "sub_org_admin_invites" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint

ALTER TABLE "sub_org_admin_invites" DROP CONSTRAINT IF EXISTS "sub_org_admin_invites_user_id_users_id_fkey";--> statement-breakpoint
ALTER TABLE "sub_org_admin_invites" ADD CONSTRAINT "sub_org_admin_invites_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

DROP INDEX IF EXISTS "sub_org_admin_invites_user_id_unique";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sub_org_admin_invites_user_id_unique" ON "sub_org_admin_invites" ("user_id") WHERE "user_id" is not null;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "sub_org_admin_invites_pending_email_uidx" ON "sub_org_admin_invites" ("email") WHERE "accepted_at" is null;
