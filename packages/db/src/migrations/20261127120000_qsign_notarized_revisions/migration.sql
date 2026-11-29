-- T-015: superadmin corrected copies of sealed QSign packages.
-- Additive and forward-only. Blue (old code) ignores every new column/table.

-- 1. Frozen certificate data per sealed version (one row per qsign_document_access row).
CREATE TABLE IF NOT EXISTS "qsign_render_snapshots" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"access_id" text NOT NULL REFERENCES "qsign_document_access"("id") ON DELETE RESTRICT,
	"primary_quicksign_project_id" text NOT NULL REFERENCES "quicksign_projects"("id") ON DELETE RESTRICT,
	"source" text NOT NULL,
	"render_input" jsonb NOT NULL,
	"layout_version" integer NOT NULL,
	"signer_count" integer NOT NULL,
	"notarized_at" timestamp NOT NULL,
	"field_text_rendered" boolean DEFAULT false NOT NULL,
	"seal_cards" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"text_overlays" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "qsign_render_snapshots_access_uidx"
	ON "qsign_render_snapshots" ("access_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "qsign_render_snapshots_project_idx"
	ON "qsign_render_snapshots" ("primary_quicksign_project_id");
--> statement-breakpoint
ALTER TABLE "qsign_render_snapshots"
	DROP CONSTRAINT IF EXISTS "qsign_render_snapshots_source_chk";
--> statement-breakpoint
ALTER TABLE "qsign_render_snapshots"
	ADD CONSTRAINT "qsign_render_snapshots_source_chk"
	CHECK ("source" IN ('seal', 'backfill', 'revision'));
--> statement-breakpoint

-- 2. Revisions (no ENP approval step: draft -> published | discarded).
CREATE TABLE IF NOT EXISTS "notarized_document_revisions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"primary_quicksign_project_id" text NOT NULL REFERENCES "quicksign_projects"("id") ON DELETE RESTRICT,
	"base_access_id" text NOT NULL REFERENCES "qsign_document_access"("id") ON DELETE RESTRICT,
	"revision_number" integer NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"reason" text,
	"overrides" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"diff" jsonb,
	"draft_version" integer DEFAULT 0 NOT NULL,
	"result_file_object_id" text REFERENCES "file_objects"("id") ON DELETE RESTRICT,
	"result_access_id" text REFERENCES "qsign_document_access"("id") ON DELETE RESTRICT,
	"result_sha256" text,
	"platform_sealed" boolean,
	"pades_level" text,
	"pdfa_status" text,
	"created_by_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
	"published_by_user_id" text REFERENCES "users"("id") ON DELETE RESTRICT,
	"published_at" timestamp,
	"discarded_at" timestamp,
	"delivered_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notarized_document_revisions_project_idx"
	ON "notarized_document_revisions" ("primary_quicksign_project_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "notarized_document_revisions_project_number_uidx"
	ON "notarized_document_revisions" ("primary_quicksign_project_id", "revision_number")
	WHERE "status" = 'published';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "notarized_document_revisions_one_draft_uidx"
	ON "notarized_document_revisions" ("primary_quicksign_project_id")
	WHERE "status" = 'draft';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notarized_document_revisions_created_by_idx"
	ON "notarized_document_revisions" ("created_by_user_id");
--> statement-breakpoint
ALTER TABLE "notarized_document_revisions"
	DROP CONSTRAINT IF EXISTS "notarized_document_revisions_status_chk";
--> statement-breakpoint
ALTER TABLE "notarized_document_revisions"
	ADD CONSTRAINT "notarized_document_revisions_status_chk"
	CHECK ("status" IN ('draft', 'published', 'discarded'));
--> statement-breakpoint
ALTER TABLE "notarized_document_revisions"
	DROP CONSTRAINT IF EXISTS "notarized_document_revisions_published_chk";
--> statement-breakpoint
ALTER TABLE "notarized_document_revisions"
	ADD CONSTRAINT "notarized_document_revisions_published_chk"
	CHECK (
		"status" <> 'published' OR (
			"reason" IS NOT NULL AND length(btrim("reason")) >= 10
			AND "result_file_object_id" IS NOT NULL
			AND "result_access_id" IS NOT NULL
			AND "result_sha256" IS NOT NULL
			AND "published_by_user_id" IS NOT NULL
			AND "published_at" IS NOT NULL
		)
	);
--> statement-breakpoint

-- 3. Supersede chain on the access gate. Rows are never deleted.
ALTER TABLE "qsign_document_access"
	ADD COLUMN IF NOT EXISTS "revision_number" integer DEFAULT 0 NOT NULL,
	ADD COLUMN IF NOT EXISTS "root_access_id" text REFERENCES "qsign_document_access"("id") ON DELETE RESTRICT,
	ADD COLUMN IF NOT EXISTS "superseded_at" timestamp,
	ADD COLUMN IF NOT EXISTS "superseded_by_access_id" text REFERENCES "qsign_document_access"("id") ON DELETE RESTRICT,
	ADD COLUMN IF NOT EXISTS "supersede_reason" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "qsign_document_access_root_access_id_idx"
	ON "qsign_document_access" ("root_access_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "qsign_document_access_superseded_by_idx"
	ON "qsign_document_access" ("superseded_by_access_id");
--> statement-breakpoint

-- 4. Project pointer/versioning. notarized_file_object_id stays THE current pointer
--    (every reader already joins through it); the original is kept separately.
ALTER TABLE "quicksign_projects"
	ADD COLUMN IF NOT EXISTS "original_notarized_file_object_id" text REFERENCES "file_objects"("id") ON DELETE RESTRICT,
	ADD COLUMN IF NOT EXISTS "current_revision_number" integer DEFAULT 0 NOT NULL,
	ADD COLUMN IF NOT EXISTS "revised_at" timestamp;
--> statement-breakpoint

-- 5. Audit events (same pattern as 20261118230000_signing_seal_failed_event).
DO $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'signing_audit_events_event_chk'
	) THEN
		ALTER TABLE "signing_audit_events"
			DROP CONSTRAINT "signing_audit_events_event_chk";
	END IF;

	ALTER TABLE "signing_audit_events"
		ADD CONSTRAINT "signing_audit_events_event_chk"
		CHECK ("event" IN (
			'field_placed',
			'field_signed',
			'field_cleared',
			'fields_batch_signed',
			'assent_accepted',
			'declined',
			'completed',
			'notarized',
			'sealed',
			'fields_confirmed',
			'seal_failed',
			'signer_email_corrected',
			'revision_published',
			'revision_discarded',
			'superseded'
		));
END $$;
