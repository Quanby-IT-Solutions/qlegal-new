-- Public (Tier 1) verification trail for qsign-sealed documents (SC "Uniform Verification -
-- Electronically Notarized Document", QR Verification V3). One row per verification step,
-- grouped by session_id (V-YYYYMMDD-XXXXX). Scans of unknown codes are kept with access_id NULL.
-- Additive only: a new table, no change to existing rows. Inserts pass a JS Date from the
-- application; created_at defaults use now() to match defaultNow().

CREATE TABLE IF NOT EXISTS "qsign_verification_events" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"session_id" text NOT NULL,
	"access_id" text REFERENCES "qsign_document_access"("id") ON DELETE SET NULL,
	"scanned_code" text NOT NULL,
	"event" text NOT NULL,
	"channel" text NOT NULL,
	"actor_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
	"ip_address" text,
	"user_agent" text,
	"device_type" text,
	"browser" text,
	"os" text,
	"country" text,
	"region" text,
	"city" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "qsign_verification_events_access_created_idx"
	ON "qsign_verification_events" ("access_id", "created_at");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "qsign_verification_events_session_id_idx"
	ON "qsign_verification_events" ("session_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "qsign_verification_events_created_at_idx"
	ON "qsign_verification_events" ("created_at");
--> statement-breakpoint

ALTER TABLE "qsign_verification_events"
	DROP CONSTRAINT IF EXISTS "qsign_verification_events_event_chk";
--> statement-breakpoint

ALTER TABLE "qsign_verification_events"
	ADD CONSTRAINT "qsign_verification_events_event_chk"
	CHECK ("event" IN ('scan_verified', 'scan_not_found'));
--> statement-breakpoint

ALTER TABLE "qsign_verification_events"
	DROP CONSTRAINT IF EXISTS "qsign_verification_events_channel_chk";
--> statement-breakpoint

ALTER TABLE "qsign_verification_events"
	ADD CONSTRAINT "qsign_verification_events_channel_chk"
	CHECK ("channel" IN ('qr_link', 'manual_entry', 'enb'));
