-- A rescheduled meeting reopens the same appointment's session room. Each reopen is a new run, and
-- its recordings must stay apart from the earlier runs' recordings (which are kept, not deleted).
-- Additive and idempotent (expand step). Not applied here; Atlas applies.

ALTER TABLE "session_rooms"
	ADD COLUMN IF NOT EXISTS "recording_session_seq" integer NOT NULL DEFAULT 1,
	ADD COLUMN IF NOT EXISTS "recording_egress_session_seq" integer,
	ADD COLUMN IF NOT EXISTS "recording_prior_egress_minutes" integer NOT NULL DEFAULT 0;

ALTER TABLE "appointment_documents"
	ADD COLUMN IF NOT EXISTS "recording_session_seq" integer;
