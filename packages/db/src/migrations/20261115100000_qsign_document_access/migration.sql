-- In-house document access gate for qsign-sealed documents (replaces the DocOnChain verify redirect).
-- One qsign_document_access row per sealed package: the persisted QS verification code, the
-- open-password hash (better-auth scrypt) and its AES-256-GCM envelope under DATA_ENCRYPTION_KEY.
-- qsign_document_access_events is the append-only open/view/password log for that package.
-- Inserts pass a JS Date from the application; created_at defaults use now() to match defaultNow().

CREATE TABLE IF NOT EXISTS "qsign_document_access" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"verification_code" text NOT NULL,
	"notarized_file_object_id" text NOT NULL REFERENCES "file_objects"("id") ON DELETE CASCADE,
	"primary_quicksign_project_id" text NOT NULL REFERENCES "quicksign_projects"("id") ON DELETE CASCADE,
	"appointment_id" text,
	"document_file_object_id" text,
	"enp_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"sha256" text NOT NULL,
	"password_hash" text NOT NULL,
	"password_ciphertext" text,
	"sealed_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "qsign_document_access_verification_code_uidx"
	ON "qsign_document_access" ("verification_code");
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "qsign_document_access_notarized_file_uidx"
	ON "qsign_document_access" ("notarized_file_object_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "qsign_document_access_primary_project_idx"
	ON "qsign_document_access" ("primary_quicksign_project_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "qsign_document_access_enp_user_id_idx"
	ON "qsign_document_access" ("enp_user_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "qsign_document_access_events" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"access_id" text NOT NULL REFERENCES "qsign_document_access"("id") ON DELETE CASCADE,
	"event" text NOT NULL,
	"channel" text NOT NULL,
	"actor_kind" text NOT NULL,
	"actor_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
	"actor_role" text NOT NULL,
	"actor_name" text,
	"actor_email" text,
	"access_session_id" text,
	"ip_address" text,
	"user_agent" text,
	"country" text,
	"region" text,
	"city" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "qsign_document_access_events_access_created_idx"
	ON "qsign_document_access_events" ("access_id", "created_at");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "qsign_document_access_events_actor_user_id_idx"
	ON "qsign_document_access_events" ("actor_user_id");
--> statement-breakpoint

ALTER TABLE "qsign_document_access_events"
	DROP CONSTRAINT IF EXISTS "qsign_document_access_events_event_chk";
--> statement-breakpoint

ALTER TABLE "qsign_document_access_events"
	ADD CONSTRAINT "qsign_document_access_events_event_chk"
	CHECK ("event" IN ('password_failed', 'password_verified', 'opened', 'viewed', 'downloaded', 'certificate_downloaded'));
--> statement-breakpoint

ALTER TABLE "qsign_document_access_events"
	DROP CONSTRAINT IF EXISTS "qsign_document_access_events_channel_chk";
--> statement-breakpoint

ALTER TABLE "qsign_document_access_events"
	ADD CONSTRAINT "qsign_document_access_events_channel_chk"
	CHECK ("channel" IN ('verify_page', 'enb', 'quicksign', 'meeting', 'compliance'));
--> statement-breakpoint

ALTER TABLE "qsign_document_access_events"
	DROP CONSTRAINT IF EXISTS "qsign_document_access_events_actor_kind_chk";
--> statement-breakpoint

ALTER TABLE "qsign_document_access_events"
	ADD CONSTRAINT "qsign_document_access_events_actor_kind_chk"
	CHECK ("actor_kind" IN ('user', 'guest'));
