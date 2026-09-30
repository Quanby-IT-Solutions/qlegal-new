ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "enp_appearance_mode" text;
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "hybrid_client_link_sent_at" timestamp;
