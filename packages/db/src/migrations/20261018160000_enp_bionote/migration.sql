-- Short biography an ENP or lawyer writes on their profile.
-- Shown on Book a Consultation when set.
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "bionote" text;
