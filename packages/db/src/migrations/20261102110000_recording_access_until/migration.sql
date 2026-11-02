-- Recording access extension: nullable access window override on session recordings.
-- Null means default linkedAt + 90 days (computed in app code).
--
-- DevOps must apply this migration. Do not db:push it onto a shared database.

ALTER TABLE "appointment_documents"
	ADD COLUMN IF NOT EXISTS "access_until" timestamp;
