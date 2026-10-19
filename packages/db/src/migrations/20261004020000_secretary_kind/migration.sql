ALTER TABLE "secretary_sub_org_memberships" ADD COLUMN IF NOT EXISTS "kind" text DEFAULT 'enp' NOT NULL;
