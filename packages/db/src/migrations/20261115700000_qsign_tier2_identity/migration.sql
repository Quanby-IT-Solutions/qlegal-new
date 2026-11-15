-- Tier 2 "Access Authorization - Verify Your Identity" (SC QR Verification V3): every viewer
-- who opens a qsign-sealed document from /verify/document/{code}, by email one-time code OR
-- by the document password, first declares who they are (individual / company or
-- organization / government agency, the organization or agency name, given / middle /
-- surname, email) and confirms it is accurate.
--
-- qsign_verification_code_requests gains verifier_identity (jsonb): the organization / agency
-- name, the name parts and the confirmation time. The existing verifier_type / verifier_name /
-- verifier_email / attested_at columns keep their meaning (verifier_name is the joined name).
--
-- qsign_verification_events accepts two more events, password_valid and password_invalid, so
-- password unlocks join the verification trail under the Tier 1 session. Their declared
-- identity uses the existing verifier_* columns plus metadata.identity (no new column).
-- The access log (qsign_document_access_events) keeps the identity in its existing metadata
-- column, so it needs no change. Additive only; existing rows are untouched.

ALTER TABLE "qsign_verification_code_requests"
	ADD COLUMN IF NOT EXISTS "verifier_identity" jsonb;
--> statement-breakpoint

ALTER TABLE "qsign_verification_events"
	DROP CONSTRAINT IF EXISTS "qsign_verification_events_event_chk";
--> statement-breakpoint

ALTER TABLE "qsign_verification_events"
	ADD CONSTRAINT "qsign_verification_events_event_chk"
	CHECK ("event" IN ('scan_verified', 'scan_not_found', 'code_sent', 'code_valid', 'code_invalid', 'access_denied', 'password_valid', 'password_invalid'));
