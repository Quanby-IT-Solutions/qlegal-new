-- Schema-drift backfill: columns that packages/db/src/schema.ts selects but no folder
-- migration creates (some exist only as loose SQL files or were added to staging by hand).
-- GET /v1/appointments/{id}/booking-quote/payment and the "Registry populate failed" log
-- depend on them. Definitions mirror schema.ts.
--
-- Staging (quanby_qsign), 2026-11-16: every column below already existed except
-- quicksign_signers.user_id (from the unapplied folder migration
-- 20261115400000_quicksign_signer_user_link). Only that column and its FK were applied
-- by hand, in one transaction; everything else is a no-op there.
--
-- Additive and idempotent: ADD COLUMN IF NOT EXISTS plus FKs guarded by a column-based
-- existence check (staging's FKs carry generated names). No drops, renames, type changes,
-- backfills or indexes. quicksign_signers.role and document_review_requests.upload_limit_mb
-- are NOT NULL with a constant default, so existing rows get the default.

ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "enb_access_request_id" text;
--> statement-breakpoint

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1
		FROM pg_constraint AS constraint_row
		JOIN pg_class AS source_table ON source_table.oid = constraint_row.conrelid
		JOIN pg_namespace AS source_namespace ON source_namespace.oid = source_table.relnamespace
		JOIN pg_class AS target_table ON target_table.oid = constraint_row.confrelid
		JOIN pg_attribute AS source_column
			ON source_column.attrelid = constraint_row.conrelid
			AND source_column.attnum = ANY (constraint_row.conkey)
		WHERE constraint_row.contype = 'f'
			AND source_namespace.nspname = 'public'
			AND source_table.relname = 'payment_intents'
			AND source_column.attname = 'enb_access_request_id'
			AND target_table.relname = 'enb_access_requests'
	) THEN
		ALTER TABLE "payment_intents"
			ADD CONSTRAINT "payment_intents_enb_access_request_id_enb_access_requests_id_fk"
			FOREIGN KEY ("enb_access_request_id") REFERENCES "enb_access_requests" ("id") ON DELETE SET NULL;
	END IF;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "upload_limit_mb" integer DEFAULT 15 NOT NULL;
--> statement-breakpoint

ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_meeting_address" text;
--> statement-breakpoint

ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "offers_open_until" timestamp;
--> statement-breakpoint

ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "notarization_type" text;
--> statement-breakpoint

ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "fee_php" integer;
--> statement-breakpoint

ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "enp_document_type_id" text;
--> statement-breakpoint

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1
		FROM pg_constraint AS constraint_row
		JOIN pg_class AS source_table ON source_table.oid = constraint_row.conrelid
		JOIN pg_namespace AS source_namespace ON source_namespace.oid = source_table.relnamespace
		JOIN pg_class AS target_table ON target_table.oid = constraint_row.confrelid
		JOIN pg_attribute AS source_column
			ON source_column.attrelid = constraint_row.conrelid
			AND source_column.attnum = ANY (constraint_row.conkey)
		WHERE constraint_row.contype = 'f'
			AND source_namespace.nspname = 'public'
			AND source_table.relname = 'document_review_request_files'
			AND source_column.attname = 'enp_document_type_id'
			AND target_table.relname = 'enp_document_types'
	) THEN
		ALTER TABLE "document_review_request_files"
			ADD CONSTRAINT "document_review_request_files_enp_document_type_id_enp_document_types_id_fk"
			FOREIGN KEY ("enp_document_type_id") REFERENCES "enp_document_types" ("id") ON DELETE SET NULL;
	END IF;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

ALTER TABLE "quicksign_signers" ADD COLUMN IF NOT EXISTS "role" text DEFAULT 'principal' NOT NULL;
--> statement-breakpoint

ALTER TABLE "quicksign_signers" ADD COLUMN IF NOT EXISTS "user_id" text;
--> statement-breakpoint

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1
		FROM pg_constraint AS constraint_row
		JOIN pg_class AS source_table ON source_table.oid = constraint_row.conrelid
		JOIN pg_namespace AS source_namespace ON source_namespace.oid = source_table.relnamespace
		JOIN pg_class AS target_table ON target_table.oid = constraint_row.confrelid
		JOIN pg_attribute AS source_column
			ON source_column.attrelid = constraint_row.conrelid
			AND source_column.attnum = ANY (constraint_row.conkey)
		WHERE constraint_row.contype = 'f'
			AND source_namespace.nspname = 'public'
			AND source_table.relname = 'quicksign_signers'
			AND source_column.attname = 'user_id'
			AND target_table.relname = 'users'
	) THEN
		ALTER TABLE "quicksign_signers"
			ADD CONSTRAINT "quicksign_signers_user_id_users_id_fk"
			FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE SET NULL;
	END IF;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "principal_signing_invite_sent_at" timestamp;
--> statement-breakpoint

ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "witness_signing_invites_sent_at" timestamp;
--> statement-breakpoint

ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "enp_signing_invite_sent_at" timestamp;
