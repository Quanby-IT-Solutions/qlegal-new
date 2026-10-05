ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "notarial_act_rates" jsonb DEFAULT '{}'::jsonb NOT NULL;
