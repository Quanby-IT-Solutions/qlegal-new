-- T-008 review: wrong step-up codes are counted per challenge; the 5th invalidates it.
ALTER TABLE "email_verification_otps"
	ADD COLUMN IF NOT EXISTS "failed_attempts" integer DEFAULT 0 NOT NULL;
