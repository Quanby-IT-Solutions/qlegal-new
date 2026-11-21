-- Additive gap fill so a notario.ph-prod–shaped database reaches the notario-qsign schema.
-- Idempotent: safe on DBs that already have some/all of these objects (IF NOT EXISTS).
-- Covers objects that lived only in schema.ts or were never migrated for prod cutover:
--   - enp_signing_certificates
--   - scp_enb_submit_schedule
--   - enp_profiles lawyer-verification + ID card columns
--   - enp_monthly_notarial_book_submissions.confirmation_emailed_at
--   - enp_profiles.directory_offered_modes default includes hybrid

CREATE TABLE IF NOT EXISTS "scp_enb_submit_schedule" (
	"id" text PRIMARY KEY DEFAULT 'singleton' NOT NULL,
	"enabled_on" text,
	"updated_by_user_id" text,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "scp_enb_submit_schedule_updated_by_user_id_users_id_fkey"
		FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "enp_signing_certificates" (
	"id" text PRIMARY KEY DEFAULT (gen_random_uuid())::text NOT NULL,
	"enp_user_id" text NOT NULL,
	"certificate_pem" text NOT NULL,
	"chain_pem" text NOT NULL,
	"encrypted_private_key" text NOT NULL,
	"serial_number" text NOT NULL,
	"subject" text NOT NULL,
	"valid_until" timestamp NOT NULL,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "enp_signing_certificates_enp_user_id_users_id_fkey"
		FOREIGN KEY ("enp_user_id") REFERENCES "users"("id") ON DELETE CASCADE,
	CONSTRAINT "enp_signing_certificates_enp_user_id_key" UNIQUE ("enp_user_id")
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "enp_signing_certificates_valid_until_idx"
	ON "enp_signing_certificates" ("valid_until");
--> statement-breakpoint

ALTER TABLE "enp_monthly_notarial_book_submissions"
	ADD COLUMN IF NOT EXISTS "confirmation_emailed_at" timestamp;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "enp_monthly_notarial_book_submissions_confirm_idx"
	ON "enp_monthly_notarial_book_submissions" ("confirmation_emailed_at");
--> statement-breakpoint

ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "lawyer_verification_status" text DEFAULT 'none' NOT NULL;
--> statement-breakpoint
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "lawyer_verification_submitted_at" timestamp;
--> statement-breakpoint
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "lawyer_verification_reviewed_at" timestamp;
--> statement-breakpoint
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "lawyer_verification_reviewed_by_user_id" text;
--> statement-breakpoint
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "lawyer_verification_rejection_reason" text;
--> statement-breakpoint
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "ibp_card_file_object_id" text;
--> statement-breakpoint
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "mcle_card_file_object_id" text;
--> statement-breakpoint
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "ptr_receipt_file_object_id" text;
--> statement-breakpoint

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint
		WHERE conname = 'enp_profiles_lawyer_verification_reviewed_by_user_id_fkey'
	) THEN
		ALTER TABLE "enp_profiles"
			ADD CONSTRAINT "enp_profiles_lawyer_verification_reviewed_by_user_id_fkey"
			FOREIGN KEY ("lawyer_verification_reviewed_by_user_id")
			REFERENCES "users"("id") ON DELETE SET NULL;
	END IF;

	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint
		WHERE conname = 'enp_profiles_ibp_card_file_object_id_fkey'
	) THEN
		ALTER TABLE "enp_profiles"
			ADD CONSTRAINT "enp_profiles_ibp_card_file_object_id_fkey"
			FOREIGN KEY ("ibp_card_file_object_id")
			REFERENCES "file_objects"("id") ON DELETE SET NULL;
	END IF;

	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint
		WHERE conname = 'enp_profiles_mcle_card_file_object_id_fkey'
	) THEN
		ALTER TABLE "enp_profiles"
			ADD CONSTRAINT "enp_profiles_mcle_card_file_object_id_fkey"
			FOREIGN KEY ("mcle_card_file_object_id")
			REFERENCES "file_objects"("id") ON DELETE SET NULL;
	END IF;

	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint
		WHERE conname = 'enp_profiles_ptr_receipt_file_object_id_fkey'
	) THEN
		ALTER TABLE "enp_profiles"
			ADD CONSTRAINT "enp_profiles_ptr_receipt_file_object_id_fkey"
			FOREIGN KEY ("ptr_receipt_file_object_id")
			REFERENCES "file_objects"("id") ON DELETE SET NULL;
	END IF;
END $$;
--> statement-breakpoint

ALTER TABLE "enp_profiles"
	ALTER COLUMN "directory_offered_modes"
	SET DEFAULT ARRAY['remote'::text, 'in_person'::text, 'hybrid'::text]::text[];
