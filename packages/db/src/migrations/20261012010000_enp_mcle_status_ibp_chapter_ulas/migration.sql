ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "ibp_chapter" text;
--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "mcle_status" text;
--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "ulas_compliance" text;
