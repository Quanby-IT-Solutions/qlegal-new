ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "signing_mode" text DEFAULT 'live' NOT NULL;
