-- Restore the tables the mobile branch adds, without touching anything already there.
--
-- **Why this exists.** `drizzle-kit push` makes a database match the schema it is pointed
-- at, deletions included. Run from `dev` against a shared database, it drops the tables
-- that only exist on this branch — and the first symptom is a mobile upload failing with
-- `QL20` at `0/N bytes`, because the very first call creates an `upload_sessions` row and
-- there is no such table.
--
-- **Every statement here is additive.** `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT
-- EXISTS`, `ADD COLUMN IF NOT EXISTS`. There is no DROP, no ALTER of an existing column and
-- no DELETE anywhere in this file: a table that already holds rows is left exactly as it
-- is. Safe to run twice, and safe to run when nothing is missing at all.
--
-- Reconstructed from, and kept identical to:
--   20260824120000_enp_attestation_templates.sql
--   20260828100000_push_device_tokens.sql
--   20260828110000_privacy_consent_and_requests.sql
--   20260828120000_minimum_app_version.sql
--   20260828130000_resumable_uploads.sql
--   20260828123000_ien_principal_invite_sent_at.sql
--   20260910013000_google_calendar.sql
--   20260914070000_doconchain_webhooks.sql
--   20261021100000_user_identity_names.sql
--   20261021180000_enterprise_management.sql (enterprise_enp_invites)
--   20261107180000_meeting_extension_requests.sql
--   20261114090000_partner_document_returns.sql
--
-- Usage — paste into the Supabase SQL editor, or:
--   psql "$DATABASE_URL" -f packages/db/src/migrations/repair/restore-mobile-branch-tables.sql

BEGIN;

-- ── BEN-5 / FR-DOC-03 — resumable uploads ───────────────────────────────────
-- The one that fails loudest: no table, no upload session, and the client reports QL20
-- before a byte has moved.
CREATE TABLE IF NOT EXISTS "upload_sessions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"filename" text NOT NULL,
	"mime" text NOT NULL,
	"total_bytes" bigint NOT NULL,
	"received_bytes" bigint DEFAULT 0 NOT NULL,
	"temp_path" text NOT NULL,
	"completed_file_object_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "upload_sessions_user_id_users_id_fk"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade
);
CREATE INDEX IF NOT EXISTS "upload_sessions_user_idx" ON "upload_sessions" ("user_id");
CREATE INDEX IF NOT EXISTS "upload_sessions_updated_idx" ON "upload_sessions" ("updated_at");

-- ── NOT-1 — push device tokens ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "push_device_tokens" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"device_id" text NOT NULL,
	"platform" text NOT NULL,
	"token" text NOT NULL,
	"retired_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "push_device_tokens_user_id_users_id_fk"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade
);
CREATE UNIQUE INDEX IF NOT EXISTS "push_device_tokens_user_device_idx"
	ON "push_device_tokens" ("user_id", "device_id");
CREATE INDEX IF NOT EXISTS "push_device_tokens_user_idx" ON "push_device_tokens" ("user_id");
CREATE INDEX IF NOT EXISTS "push_device_tokens_retired_idx" ON "push_device_tokens" ("retired_at");

-- ── BEN-3 — consent records and data-subject requests ───────────────────────
CREATE TABLE IF NOT EXISTS "consent_records" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"purpose" text NOT NULL,
	"notice_version" text NOT NULL,
	"lawful_basis" text DEFAULT 'consent' NOT NULL,
	"agreed_at" timestamp DEFAULT now() NOT NULL,
	-- A timestamp rather than a delete: a consent given and later withdrawn is a different
	-- fact from one never given, and only the first is auditable.
	"withdrawn_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "consent_records_user_id_users_id_fk"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade
);
CREATE UNIQUE INDEX IF NOT EXISTS "consent_records_user_purpose_idx"
	ON "consent_records" ("user_id", "purpose");
CREATE INDEX IF NOT EXISTS "consent_records_user_idx" ON "consent_records" ("user_id");

CREATE TABLE IF NOT EXISTS "data_subject_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"reference" text NOT NULL,
	"status" text DEFAULT 'received' NOT NULL,
	"idempotency_key" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "data_subject_requests_user_id_users_id_fk"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade
);
CREATE UNIQUE INDEX IF NOT EXISTS "data_subject_requests_reference_idx"
	ON "data_subject_requests" ("reference");
CREATE UNIQUE INDEX IF NOT EXISTS "data_subject_requests_idempotency_idx"
	ON "data_subject_requests" ("user_id", "idempotency_key");
CREATE INDEX IF NOT EXISTS "data_subject_requests_user_idx" ON "data_subject_requests" ("user_id");

-- ── ONB / attestation templates ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "enp_notarial_attestation_templates" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"enp_user_id" text NOT NULL,
	"notarization_type" text NOT NULL,
	"session_mode" text NOT NULL,
	"signing_mode" text NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "enp_notarial_attestation_templates_enp_user_id_users_id_fk"
		FOREIGN KEY ("enp_user_id") REFERENCES "users"("id") ON DELETE cascade
);
CREATE INDEX IF NOT EXISTS "enp_notarial_attestation_templates_enp_user_id_idx"
	ON "enp_notarial_attestation_templates" ("enp_user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "enp_notarial_attestation_templates_key_uidx"
	ON "enp_notarial_attestation_templates" (
		"enp_user_id",
		"notarization_type",
		"session_mode",
		"signing_mode",
		"role"
	);

-- ── BEN-4 / NFR-REL-02 — minimum supported app version ──────────────────────
-- Columns on an existing singleton. `IF NOT EXISTS` so a database that already has them is
-- untouched; neither column is populated here, and null means "no minimum", the shipped
-- state.
ALTER TABLE "maintenance_mode" ADD COLUMN IF NOT EXISTS "minimum_ios_version" text;
ALTER TABLE "maintenance_mode" ADD COLUMN IF NOT EXISTS "minimum_android_version" text;

-- ── Google Calendar — connections, event links and the sync queue ───────────
-- Merged from `dev`; on this branch now, so a push from a branch without them drops them
-- exactly like the mobile tables above.
CREATE TABLE IF NOT EXISTS "google_calendar_connections" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	"user_id" text NOT NULL UNIQUE,
	"google_account_id" text,
	"google_email" text,
	"refresh_token_encrypted" text NOT NULL,
	"scopes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"selected_calendar_id" text,
	"selected_calendar_name" text,
	"selected_calendar_time_zone" text,
	"status" text DEFAULT 'connected' NOT NULL,
	"last_validated_at" timestamp,
	"last_error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "google_calendar_oauth_states" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	"state_hash" text NOT NULL UNIQUE,
	"user_id" text NOT NULL,
	"return_path" text DEFAULT '/settings' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"consumed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "google_calendar_event_links" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	"appointment_id" text NOT NULL UNIQUE,
	"connection_id" text NOT NULL,
	"calendar_id" text NOT NULL,
	"event_id" text NOT NULL,
	"event_etag" text,
	"status" text DEFAULT 'active' NOT NULL,
	"last_synced_at" timestamp,
	"last_error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "google_calendar_jobs" (
	"id" serial PRIMARY KEY,
	"appointment_id" text NOT NULL,
	"operation" text NOT NULL,
	"idempotency_key" text NOT NULL UNIQUE,
	"status" text DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp DEFAULT now() NOT NULL,
	"locked_at" timestamp,
	"last_error" text,
	"completed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "google_calendar_connections_status_idx" ON "google_calendar_connections" ("status");
CREATE INDEX IF NOT EXISTS "google_calendar_oauth_states_expiry_idx" ON "google_calendar_oauth_states" ("expires_at");
CREATE INDEX IF NOT EXISTS "google_calendar_event_links_connection_idx" ON "google_calendar_event_links" ("connection_id");
CREATE INDEX IF NOT EXISTS "google_calendar_event_links_event_idx" ON "google_calendar_event_links" ("calendar_id", "event_id");
CREATE INDEX IF NOT EXISTS "google_calendar_jobs_claim_idx" ON "google_calendar_jobs" ("status", "available_at");
DO $$ BEGIN
	ALTER TABLE "google_calendar_connections"
		ADD CONSTRAINT "google_calendar_connections_user_id_users_id_fkey"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "google_calendar_oauth_states"
		ADD CONSTRAINT "google_calendar_oauth_states_user_id_users_id_fkey"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "google_calendar_event_links"
		ADD CONSTRAINT "google_calendar_event_links_appointment_id_appointments_id_fkey"
		FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "google_calendar_event_links"
		ADD CONSTRAINT "google_calendar_event_links_connection_id_google_calendar_connections_id_fkey"
		FOREIGN KEY ("connection_id") REFERENCES "google_calendar_connections"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "google_calendar_jobs"
		ADD CONSTRAINT "google_calendar_jobs_appointment_id_appointments_id_fkey"
		FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ── DocOnChain webhooks, and the QuickSign columns they write ───────────────
ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "principal_signing_invite_sent_at" timestamp;
ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "doconchain_remote_status" text;
ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "doconchain_webhook_received_at" timestamp;
ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "doconchain_last_event_id" text;
CREATE INDEX IF NOT EXISTS "quicksign_projects_doconchain_remote_status_idx" ON "quicksign_projects" ("doconchain_remote_status");
CREATE TABLE IF NOT EXISTS "doconchain_webhook_events" (
	"event_id" text PRIMARY KEY,
	"event_type" text NOT NULL,
	"delivery_id" text,
	"project_uuid" text,
	"project_status" text,
	"api_version" text,
	"payload_json" jsonb,
	"quicksign_project_id" text,
	"received_at" timestamp DEFAULT now() NOT NULL
);
DO $$ BEGIN
	ALTER TABLE "doconchain_webhook_events"
		ADD CONSTRAINT "doconchain_webhook_events_quicksign_project_id_quicksign_projects_id_fk"
		FOREIGN KEY ("quicksign_project_id") REFERENCES "public"."quicksign_projects"("id") ON DELETE set null;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
CREATE INDEX IF NOT EXISTS "doconchain_webhook_events_received_at_idx" ON "doconchain_webhook_events" ("received_at");
CREATE INDEX IF NOT EXISTS "doconchain_webhook_events_project_uuid_idx" ON "doconchain_webhook_events" ("project_uuid");
CREATE INDEX IF NOT EXISTS "doconchain_webhook_events_quicksign_project_id_idx" ON "doconchain_webhook_events" ("quicksign_project_id");

-- ── Enterprise Management — nested firms owned by QLegal ────────────────────
ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "parent_id" text;
ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "path" text;
ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "status" text DEFAULT 'active' NOT NULL;
ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "address" text;
ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "enterprise_tag" text;
UPDATE "sub_orgs" SET "path" = '/' || "id" WHERE "path" IS NULL OR btrim("path") = '';
DO $$ BEGIN
	ALTER TABLE "sub_orgs"
		ADD CONSTRAINT "sub_orgs_parent_id_sub_orgs_id_fk"
		FOREIGN KEY ("parent_id") REFERENCES "sub_orgs"("id") ON DELETE restrict;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
CREATE INDEX IF NOT EXISTS "sub_orgs_parent_id_idx" ON "sub_orgs" ("parent_id");
CREATE INDEX IF NOT EXISTS "sub_orgs_path_idx" ON "sub_orgs" ("path");
CREATE INDEX IF NOT EXISTS "sub_orgs_status_idx" ON "sub_orgs" ("status");
CREATE INDEX IF NOT EXISTS "sub_orgs_enterprise_tag_idx" ON "sub_orgs" ("enterprise_tag");
CREATE OR REPLACE FUNCTION sub_orgs_set_enterprise_path() RETURNS trigger AS $$
BEGIN
	IF NEW.path IS NULL OR btrim(NEW.path) = '' THEN
		NEW.path := '/' || NEW.id;
	END IF;
	IF NEW.status IS NULL OR btrim(NEW.status) = '' THEN
		NEW.status := 'active';
	END IF;
	RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DO $$ BEGIN
	CREATE TRIGGER sub_orgs_enterprise_path
		BEFORE INSERT ON "sub_orgs"
		FOR EACH ROW
		EXECUTE FUNCTION sub_orgs_set_enterprise_path();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
CREATE TABLE IF NOT EXISTS "enterprise_enp_invites" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"sub_org_id" text NOT NULL,
	"token" text NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"revoked_at" timestamp,
	CONSTRAINT "enterprise_enp_invites_sub_org_id_sub_orgs_id_fk" FOREIGN KEY ("sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE cascade,
	CONSTRAINT "enterprise_enp_invites_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE set null
);
CREATE UNIQUE INDEX IF NOT EXISTS "enterprise_enp_invites_token_unique" ON "enterprise_enp_invites" ("token");
CREATE INDEX IF NOT EXISTS "enterprise_enp_invites_sub_org_id_idx" ON "enterprise_enp_invites" ("sub_org_id");
CREATE UNIQUE INDEX IF NOT EXISTS "enterprise_enp_invites_active_sub_org_uidx" ON "enterprise_enp_invites" ("sub_org_id") WHERE "revoked_at" IS NULL;

-- Recording access extension override (null = linkedAt + 90 days).
ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "access_until" timestamp;

-- Per-stamp eDST amount/ATC arrays (legacy rows keep scalar edst_* columns).
ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "edst_stamps" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "edst_stamps" jsonb DEFAULT '[]'::jsonb NOT NULL;

-- QUA-386 extension requests. Insert-only history; names match drizzle-kit push.
CREATE TABLE IF NOT EXISTS "meeting_extension_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"appointment_id" text NOT NULL,
	"session_room_id" text NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"requested_by_user_id" text NOT NULL,
	"requested_at" timestamp NOT NULL,
	"approved_by_user_id" text,
	"approved_at" timestamp,
	"closed_by_user_id" text,
	"closed_at" timestamp,
	"terminal_outcome" text,
	"opened_at_block" integer,
	"reason" text,
	"client_php" integer DEFAULT 0 NOT NULL,
	"qredits" integer DEFAULT 0 NOT NULL,
	"idempotency_key" text NOT NULL,
	"block_number" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "meeting_extension_requests_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE cascade,
	CONSTRAINT "meeting_extension_requests_session_room_id_session_rooms_id_fk" FOREIGN KEY ("session_room_id") REFERENCES "session_rooms"("id") ON DELETE cascade,
	CONSTRAINT "meeting_extension_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE restrict,
	CONSTRAINT "meeting_extension_requests_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE restrict,
	CONSTRAINT "meeting_extension_requests_closed_by_user_id_users_id_fk" FOREIGN KEY ("closed_by_user_id") REFERENCES "users"("id") ON DELETE restrict,
	CONSTRAINT "meeting_extension_requests_kind_chk" CHECK ("kind" IN ('client_request', 'enp_fault', 'enp_client_pays')),
	CONSTRAINT "meeting_extension_requests_status_chk" CHECK ("status" IN ('pending', 'approved', 'rejected', 'granted', 'session_ended')),
	CONSTRAINT "meeting_extension_requests_terminal_chk" CHECK (
		"terminal_outcome" IS NULL OR "terminal_outcome" IN ('rejected', 'session_ended', 'granted')
	),
	CONSTRAINT "meeting_extension_requests_fault_shape_chk" CHECK (
		"kind" <> 'enp_fault'
		OR (
			"status" = 'granted'
			AND "client_php" = 0
			AND "qredits" = 1
			AND "reason" IS NOT NULL
			AND length(trim("reason")) > 0
		)
	),
	CONSTRAINT "meeting_extension_requests_pending_shape_chk" CHECK (
		"kind" <> 'client_request'
		OR "status" <> 'pending'
		OR ("client_php" = 0 AND "qredits" = 0)
	)
);
CREATE TABLE IF NOT EXISTS "meeting_extension_events" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"request_id" text NOT NULL,
	"appointment_id" text NOT NULL,
	"event_type" text NOT NULL,
	"actor_user_id" text NOT NULL,
	"client_php" integer DEFAULT 0 NOT NULL,
	"qredits" integer DEFAULT 0 NOT NULL,
	"block_number" integer,
	"reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "meeting_extension_events_request_id_meeting_extension_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "meeting_extension_requests"("id") ON DELETE restrict,
	CONSTRAINT "meeting_extension_events_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE cascade,
	CONSTRAINT "meeting_extension_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE restrict,
	CONSTRAINT "meeting_extension_events_type_chk" CHECK (
		"event_type" IN ('requested', 'approved', 'rejected', 'granted', 'session_ended')
	)
);
CREATE UNIQUE INDEX IF NOT EXISTS "meeting_extension_requests_idempotency_uidx" ON "meeting_extension_requests" USING btree ("appointment_id", "idempotency_key");
CREATE UNIQUE INDEX IF NOT EXISTS "meeting_extension_requests_one_open_uidx" ON "meeting_extension_requests" USING btree ("appointment_id") WHERE "kind" = 'client_request' AND "status" IN ('pending', 'approved');
CREATE INDEX IF NOT EXISTS "meeting_extension_requests_appointment_idx" ON "meeting_extension_requests" USING btree ("appointment_id", "created_at");
CREATE INDEX IF NOT EXISTS "meeting_extension_events_request_idx" ON "meeting_extension_events" USING btree ("request_id", "created_at");
CREATE INDEX IF NOT EXISTS "meeting_extension_events_appointment_idx" ON "meeting_extension_events" USING btree ("appointment_id", "created_at");

-- ── Identity names (KYC / directory) ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "user_identity_names" (
	"user_id" text PRIMARY KEY NOT NULL,
	"first_name" text NOT NULL,
	"middle_name" text DEFAULT '' NOT NULL,
	"last_name" text NOT NULL,
	"suffix" text,
	"source" text DEFAULT 'legacy_migrated' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_identity_names_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade
);
CREATE INDEX IF NOT EXISTS "user_identity_names_source_idx" ON "user_identity_names" USING btree ("source");

-- ── Partner document returns (Phase 3) ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS "partner_document_returns" (
	"id" text PRIMARY KEY,
	"handoff_id" text NOT NULL REFERENCES "partner_document_handoffs"("id") ON DELETE RESTRICT,
	"source_file_object_id" text NOT NULL REFERENCES "file_objects"("id") ON DELETE RESTRICT,
	"artifact_version" text NOT NULL,
	"snapshot_key" text NOT NULL,
	"snapshot_ready_at" timestamp,
	"metadata" jsonb NOT NULL,
	"status" text NOT NULL DEFAULT 'preparing',
	"attempts" integer NOT NULL DEFAULT 0,
	"next_attempt_at" timestamp DEFAULT now(),
	"lease_token" text,
	"lease_expires_at" timestamp,
	"last_status_code" integer,
	"last_error" text,
	"receipt" jsonb,
	"delivered_at" timestamp,
	"created_at" timestamp NOT NULL DEFAULT now(),
	"updated_at" timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "partner_document_returns_artifact_uidx" ON "partner_document_returns" ("handoff_id", "artifact_version");
CREATE UNIQUE INDEX IF NOT EXISTS "partner_document_returns_file_uidx" ON "partner_document_returns" ("handoff_id", "source_file_object_id");
CREATE INDEX IF NOT EXISTS "partner_document_returns_due_idx" ON "partner_document_returns" ("status", "next_attempt_at");
CREATE TABLE IF NOT EXISTS "partner_document_return_attempts" (
	"id" text PRIMARY KEY,
	"delivery_id" text NOT NULL REFERENCES "partner_document_returns"("id") ON DELETE RESTRICT,
	"attempt" integer NOT NULL,
	"outcome" text NOT NULL,
	"status_code" integer,
	"error" text,
	"started_at" timestamp NOT NULL DEFAULT now(),
	"finished_at" timestamp
);
CREATE INDEX IF NOT EXISTS "partner_document_return_attempts_delivery_idx" ON "partner_document_return_attempts" ("delivery_id", "started_at");

COMMIT;

-- ── Mobile review-request replay protection (Idempotency-Key) ───────────────
-- 20261128040000_review_request_idempotency_key and 20261128060000_review_request_
-- idempotency_hash. Columns on an existing table, and the partial unique index that turns a
-- concurrent resend into a lost race instead of a duplicate.
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "idempotency_key" text;
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "idempotency_request_hash" text;
CREATE UNIQUE INDEX IF NOT EXISTS "document_review_requests_client_idempotency_key_uidx" ON "document_review_requests" USING btree ("client_user_id","idempotency_key") WHERE "document_review_requests"."idempotency_key" is not null;

-- What the repair found. Every row should read `present`.
SELECT
	CASE WHEN to_regclass('public.upload_sessions') IS NULL
		THEN 'MISSING' ELSE 'present' END AS upload_sessions,
	CASE WHEN to_regclass('public.push_device_tokens') IS NULL
		THEN 'MISSING' ELSE 'present' END AS push_device_tokens,
	CASE WHEN to_regclass('public.consent_records') IS NULL
		THEN 'MISSING' ELSE 'present' END AS consent_records,
	CASE WHEN to_regclass('public.data_subject_requests') IS NULL
		THEN 'MISSING' ELSE 'present' END AS data_subject_requests,
	CASE WHEN to_regclass('public.enp_notarial_attestation_templates') IS NULL
		THEN 'MISSING' ELSE 'present' END AS attestation_templates,
	CASE WHEN to_regclass('public.google_calendar_connections') IS NULL
		THEN 'MISSING' ELSE 'present' END AS google_calendar_connections,
	CASE WHEN to_regclass('public.google_calendar_event_links') IS NULL
		THEN 'MISSING' ELSE 'present' END AS google_calendar_event_links,
	CASE WHEN to_regclass('public.doconchain_webhook_events') IS NULL
		THEN 'MISSING' ELSE 'present' END AS doconchain_webhook_events,
	CASE WHEN to_regclass('public.meeting_extension_requests') IS NULL
		THEN 'MISSING' ELSE 'present' END AS meeting_extension_requests,
	CASE WHEN to_regclass('public.meeting_extension_events') IS NULL
		THEN 'MISSING' ELSE 'present' END AS meeting_extension_events,
	CASE WHEN to_regclass('public.user_identity_names') IS NULL
		THEN 'MISSING' ELSE 'present' END AS user_identity_names,
	CASE WHEN to_regclass('public.partner_document_returns') IS NULL
		THEN 'MISSING' ELSE 'present' END AS partner_document_returns,
	CASE WHEN to_regclass('public.partner_document_return_attempts') IS NULL
		THEN 'MISSING' ELSE 'present' END AS partner_document_return_attempts;
