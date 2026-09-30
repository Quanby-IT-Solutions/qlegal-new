ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "hyperverge_dedupe_enrolled_at" timestamp;
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "hyperverge_dedupe_uid" text;
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "identity_review_reason" text;
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "identity_review_matched_uid" text;

ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "hyperverge_dedupe_enrolled_at" timestamp;
ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "hyperverge_dedupe_uid" text;
ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "identity_review_reason" text;
ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "identity_review_matched_uid" text;
