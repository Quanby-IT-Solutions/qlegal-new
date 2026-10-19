CREATE TABLE IF NOT EXISTS "secretary_invites" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text,
	"sub_org_id" text NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"kind" text DEFAULT 'enp' NOT NULL,
	"created_by_user_id" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"accepted_at" timestamp,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "secretary_invites_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL,
	CONSTRAINT "secretary_invites_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE CASCADE,
	CONSTRAINT "secretary_invites_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "secretary_invites_sub_org_id_idx" ON "secretary_invites" ("sub_org_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "secretary_invites_email_idx" ON "secretary_invites" ("email");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "secretary_invites_pending_email_uidx" ON "secretary_invites" ("email") WHERE "accepted_at" is null and "revoked_at" is null;
