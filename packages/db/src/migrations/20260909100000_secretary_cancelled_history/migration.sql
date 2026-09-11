ALTER TABLE "appointments"
	ADD COLUMN IF NOT EXISTS "reassignment_closed_at" timestamp;
