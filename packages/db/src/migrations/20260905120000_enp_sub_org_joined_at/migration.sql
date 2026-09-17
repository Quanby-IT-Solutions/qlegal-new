ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "sub_org_joined_at" timestamp;

UPDATE "enp_profiles"
SET "sub_org_joined_at" = "created_at"
WHERE "sub_org_joined_at" IS NULL;

ALTER TABLE "enp_profiles"
	ALTER COLUMN "sub_org_joined_at" SET DEFAULT now(),
	ALTER COLUMN "sub_org_joined_at" SET NOT NULL;
