ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "kyc_name_review_required" boolean DEFAULT false NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "kyc_name_capture_settled" boolean DEFAULT true NOT NULL;
