ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "kyc_bypass" boolean DEFAULT false NOT NULL;
