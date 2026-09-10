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

COMMIT;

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
		THEN 'MISSING' ELSE 'present' END AS attestation_templates;
