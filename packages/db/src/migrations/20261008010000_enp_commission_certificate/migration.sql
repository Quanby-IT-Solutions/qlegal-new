-- Commission status certificate uploaded during ENP onboarding; admin approval skips QLearn.
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "commission_certificate_file_object_id" text REFERENCES "file_objects"("id") ON DELETE SET NULL,
	ADD COLUMN IF NOT EXISTS "commission_certificate_status" text DEFAULT 'none' NOT NULL,
	ADD COLUMN IF NOT EXISTS "commission_certificate_submitted_at" timestamp,
	ADD COLUMN IF NOT EXISTS "commission_certificate_reviewed_at" timestamp,
	ADD COLUMN IF NOT EXISTS "commission_certificate_reviewed_by_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
	ADD COLUMN IF NOT EXISTS "commission_certificate_rejection_reason" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enp_profiles_commission_certificate_status_idx"
	ON "enp_profiles" ("commission_certificate_status")
	WHERE "commission_certificate_status" <> 'none';
