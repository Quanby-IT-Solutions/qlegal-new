ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "storage_expires_at" timestamp;

UPDATE "registry_acts"
SET "storage_expires_at" = "executed_at" + interval '90 days'
WHERE "storage_expires_at" IS NULL;

ALTER TABLE "registry_acts" ALTER COLUMN "storage_expires_at" SET NOT NULL;

CREATE INDEX IF NOT EXISTS "registry_acts_enp_storage_expires_idx"
	ON "registry_acts" USING btree ("enp_user_id", "storage_expires_at");
