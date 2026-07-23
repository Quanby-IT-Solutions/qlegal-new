ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "doconchain_sub_org_uuid" text;
CREATE INDEX IF NOT EXISTS "sub_orgs_doconchain_sub_org_uuid_idx" ON "sub_orgs" ("doconchain_sub_org_uuid");
