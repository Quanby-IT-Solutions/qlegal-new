ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "cancel_reason" text;
ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "cancel_reason_code" text;
