-- Tier 2 of the SC "Uniform Verification - Electronically Notarized Document" flow (QR
-- Verification V3): a verifier who is not a party opens the full qsign-sealed document with a
-- 6-digit code sent by email.
--
-- qsign_verification_code_requests holds one row per code request: who asked (type, name,
-- email, attestation time), an HMAC of the current code (never the code), attempts, resend
-- count and the 72-hour expiry.
--
-- qsign_verification_events (the PR1 trail) gains the code_sent / code_valid / code_invalid /
-- access_denied events plus the verifier's declared type, name and email and a metadata
-- column. Additive only; existing rows keep NULL in the new columns.

CREATE TABLE IF NOT EXISTS "qsign_verification_code_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"session_id" text NOT NULL,
	"access_id" text NOT NULL REFERENCES "qsign_document_access"("id") ON DELETE CASCADE,
	"verifier_type" text NOT NULL,
	"verifier_name" text NOT NULL,
	"verifier_email" text NOT NULL,
	"attested_at" timestamp NOT NULL,
	"code_hash" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"send_count" integer DEFAULT 1 NOT NULL,
	"last_sent_at" timestamp NOT NULL,
	"expires_at" timestamp NOT NULL,
	"verified_at" timestamp,
	"principal_notified_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "qsign_verification_code_requests_verifier_type_chk"
		CHECK ("verifier_type" IN ('private_individual', 'company', 'government_agency'))
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "qsign_verification_code_requests_access_email_idx"
	ON "qsign_verification_code_requests" ("access_id", "verifier_email");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "qsign_verification_code_requests_session_id_idx"
	ON "qsign_verification_code_requests" ("session_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "qsign_verification_code_requests_created_at_idx"
	ON "qsign_verification_code_requests" ("created_at");
--> statement-breakpoint

ALTER TABLE "qsign_verification_events"
	ADD COLUMN IF NOT EXISTS "verifier_type" text;
--> statement-breakpoint

ALTER TABLE "qsign_verification_events"
	ADD COLUMN IF NOT EXISTS "verifier_name" text;
--> statement-breakpoint

ALTER TABLE "qsign_verification_events"
	ADD COLUMN IF NOT EXISTS "verifier_email" text;
--> statement-breakpoint

ALTER TABLE "qsign_verification_events"
	ADD COLUMN IF NOT EXISTS "metadata" jsonb;
--> statement-breakpoint

ALTER TABLE "qsign_verification_events"
	DROP CONSTRAINT IF EXISTS "qsign_verification_events_event_chk";
--> statement-breakpoint

ALTER TABLE "qsign_verification_events"
	ADD CONSTRAINT "qsign_verification_events_event_chk"
	CHECK ("event" IN ('scan_verified', 'scan_not_found', 'code_sent', 'code_valid', 'code_invalid', 'access_denied'));
--> statement-breakpoint

ALTER TABLE "qsign_verification_events"
	DROP CONSTRAINT IF EXISTS "qsign_verification_events_verifier_type_chk";
--> statement-breakpoint

ALTER TABLE "qsign_verification_events"
	ADD CONSTRAINT "qsign_verification_events_verifier_type_chk"
	CHECK ("verifier_type" IS NULL OR "verifier_type" IN ('private_individual', 'company', 'government_agency'));
