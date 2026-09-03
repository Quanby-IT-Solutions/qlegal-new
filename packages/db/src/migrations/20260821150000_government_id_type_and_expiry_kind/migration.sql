ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "government_id_type" text;
ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "government_id_expiry_kind" text DEFAULT 'unknown' NOT NULL;

ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "government_id_type" text;
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "government_id_expiry_kind" text DEFAULT 'unknown' NOT NULL;

-- Existing dated expiries
UPDATE "client_profiles"
SET "government_id_expiry_kind" = 'dated'
WHERE "government_id_valid_until" IS NOT NULL;

UPDATE "enp_profiles"
SET "government_id_expiry_kind" = 'dated'
WHERE "government_id_valid_until" IS NOT NULL;
