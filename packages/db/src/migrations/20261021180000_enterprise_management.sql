ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "parent_id" text;
--> statement-breakpoint
ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "path" text;
--> statement-breakpoint
ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "status" text DEFAULT 'active' NOT NULL;
--> statement-breakpoint
ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "address" text;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION sub_orgs_set_enterprise_path() RETURNS trigger AS $$
BEGIN
	IF NEW.path IS NULL OR btrim(NEW.path) = '' THEN
		NEW.path := '/' || NEW.id;
	END IF;
	IF NEW.status IS NULL OR btrim(NEW.status) = '' THEN
		NEW.status := 'active';
	END IF;
	RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS sub_orgs_enterprise_path ON "sub_orgs";
--> statement-breakpoint
CREATE TRIGGER sub_orgs_enterprise_path
	BEFORE INSERT ON "sub_orgs"
	FOR EACH ROW
	EXECUTE FUNCTION sub_orgs_set_enterprise_path();
--> statement-breakpoint
UPDATE "sub_orgs"
SET "path" = '/' || "id"
WHERE "path" IS NULL OR btrim("path") = '';
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "sub_orgs"
		ADD CONSTRAINT "sub_orgs_parent_id_sub_orgs_id_fk"
		FOREIGN KEY ("parent_id") REFERENCES "sub_orgs"("id") ON DELETE restrict;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sub_orgs_parent_id_idx" ON "sub_orgs" USING btree ("parent_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sub_orgs_path_idx" ON "sub_orgs" USING btree ("path");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sub_orgs_status_idx" ON "sub_orgs" USING btree ("status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "enterprise_enp_invites" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"sub_org_id" text NOT NULL,
	"token" text NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"revoked_at" timestamp,
	CONSTRAINT "enterprise_enp_invites_sub_org_id_sub_orgs_id_fk" FOREIGN KEY ("sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE cascade,
	CONSTRAINT "enterprise_enp_invites_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "enterprise_enp_invites_token_unique" ON "enterprise_enp_invites" USING btree ("token");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enterprise_enp_invites_sub_org_id_idx" ON "enterprise_enp_invites" USING btree ("sub_org_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "enterprise_enp_invites_active_sub_org_uidx" ON "enterprise_enp_invites" USING btree ("sub_org_id") WHERE "revoked_at" IS NULL;
