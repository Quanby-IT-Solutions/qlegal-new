ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "legal_specializations" text[] DEFAULT ARRAY[]::text[] NOT NULL;
