-- Supreme Court PDF/A copy (QSIGN_SC_PDFA_COPY_ENABLED). The seal keeps the user/ENP copy as
-- quicksign_projects.notarized_file_object_id (unchanged, encrypted when configured) and may also
-- store an unencrypted PDF/A-2b copy, signed separately, for the Supreme Court sync.
-- registry_acts records which stored file the last successful SC upload sent and the SHA-256 of
-- the exact bytes sent.
-- Additive and idempotent: nullable columns only, no defaults, no backfill, no data rewrite.
-- Apply manually with approval; never through db:migrate or db:push.

ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "sc_pdfa_file_object_id" text;
--> statement-breakpoint

ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "sc_pdfa_sha256" text;
--> statement-breakpoint

ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "sc_pdfa_status" text;
--> statement-breakpoint

ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "sc_pdfa_error" text;
--> statement-breakpoint

ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "sc_pdfa_built_at" timestamp;
--> statement-breakpoint

ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "sc_pdfa_pades_level" text;
--> statement-breakpoint

ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "sc_sent_file_object_id" text;
--> statement-breakpoint

ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "sc_sent_sha256" text;
--> statement-breakpoint

ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "sc_sent_kind" text;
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
			AND source_table.relname = 'quicksign_projects'
			AND source_column.attname = 'sc_pdfa_file_object_id'
			AND target_table.relname = 'file_objects'
	) THEN
		ALTER TABLE "quicksign_projects"
			ADD CONSTRAINT "quicksign_projects_sc_pdfa_file_object_id_file_objects_id_fkey"
			FOREIGN KEY ("sc_pdfa_file_object_id") REFERENCES "file_objects"("id") ON DELETE SET NULL;
	END IF;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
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
			AND source_table.relname = 'registry_acts'
			AND source_column.attname = 'sc_sent_file_object_id'
			AND target_table.relname = 'file_objects'
	) THEN
		ALTER TABLE "registry_acts"
			ADD CONSTRAINT "registry_acts_sc_sent_file_object_id_file_objects_id_fkey"
			FOREIGN KEY ("sc_sent_file_object_id") REFERENCES "file_objects"("id") ON DELETE SET NULL;
	END IF;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "quicksign_projects_sc_pdfa_file_object_id_idx"
	ON "quicksign_projects" USING btree ("sc_pdfa_file_object_id");
