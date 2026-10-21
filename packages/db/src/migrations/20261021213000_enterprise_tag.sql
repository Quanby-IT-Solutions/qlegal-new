ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "enterprise_tag" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sub_orgs_enterprise_tag_idx" ON "sub_orgs" USING btree ("enterprise_tag");
