ALTER TABLE "tickets"
	ADD COLUMN IF NOT EXISTS "category" text NOT NULL DEFAULT 'other';
