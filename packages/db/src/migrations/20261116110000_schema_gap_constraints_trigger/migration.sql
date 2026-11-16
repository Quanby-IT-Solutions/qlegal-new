-- Staging schema gaps: objects defined by earlier migration SQL that never reached
-- quanby_qsign (staging was partly built by drizzle push). schema.ts does not model
-- these CHECKs or the trigger, so a future drizzle push could drop them again.
-- Sources:
--   20260814090000_file_scan_worker: file_objects_virus_scan_status_check and the two
--     inline file_scan_jobs CHECKs (named here with Postgres's default inline names).
--   20261031140000_ph_notarial_document_type: document_review_request_files_ph_document_type_other_chk.
--   20261021180000_enterprise_management.sql: sub_orgs_set_enterprise_path() and the
--     sub_orgs_enterprise_path BEFORE INSERT trigger, plus its path backfill.
-- Idempotent: each CHECK is added only when no constraint with that name exists on the
-- table, as NOT VALID and then validated. The backfill only fills NULL or blank paths.

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint
		WHERE conname = 'file_objects_virus_scan_status_check'
			AND conrelid = 'public.file_objects'::regclass
	) THEN
		ALTER TABLE "file_objects"
			ADD CONSTRAINT "file_objects_virus_scan_status_check"
			CHECK ("virus_scan_status" IN ('pending', 'clean', 'infected', 'error', 'skipped')) NOT VALID;
	END IF;
END $$;
--> statement-breakpoint

ALTER TABLE "file_objects" VALIDATE CONSTRAINT "file_objects_virus_scan_status_check";
--> statement-breakpoint

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint
		WHERE conname = 'file_scan_jobs_status_check'
			AND conrelid = 'public.file_scan_jobs'::regclass
	) THEN
		ALTER TABLE "file_scan_jobs"
			ADD CONSTRAINT "file_scan_jobs_status_check"
			CHECK ("status" IN ('queued', 'processing', 'retry', 'complete', 'failed')) NOT VALID;
	END IF;
END $$;
--> statement-breakpoint

ALTER TABLE "file_scan_jobs" VALIDATE CONSTRAINT "file_scan_jobs_status_check";
--> statement-breakpoint

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint
		WHERE conname = 'file_scan_jobs_attempts_check'
			AND conrelid = 'public.file_scan_jobs'::regclass
	) THEN
		ALTER TABLE "file_scan_jobs"
			ADD CONSTRAINT "file_scan_jobs_attempts_check"
			CHECK ("attempts" >= 0) NOT VALID;
	END IF;
END $$;
--> statement-breakpoint

ALTER TABLE "file_scan_jobs" VALIDATE CONSTRAINT "file_scan_jobs_attempts_check";
--> statement-breakpoint

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint
		WHERE conname = 'document_review_request_files_ph_document_type_other_chk'
			AND conrelid = 'public.document_review_request_files'::regclass
	) THEN
		ALTER TABLE "document_review_request_files"
			ADD CONSTRAINT "document_review_request_files_ph_document_type_other_chk"
			CHECK (
				(
					"ph_document_type" IS NULL
					AND "document_type_other" IS NULL
				)
				OR (
					"ph_document_type" = 'other'
					AND "document_type_other" IS NOT NULL
					AND "document_type_other" = btrim("document_type_other")
					AND char_length("document_type_other") BETWEEN 1 AND 120
				)
				OR (
					"ph_document_type" IS NOT NULL
					AND "ph_document_type" <> 'other'
					AND "document_type_other" IS NULL
				)
			) NOT VALID;
	END IF;
END $$;
--> statement-breakpoint

ALTER TABLE "document_review_request_files" VALIDATE CONSTRAINT "document_review_request_files_ph_document_type_other_chk";
--> statement-breakpoint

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
--> statement-breakpoint

DROP TRIGGER IF EXISTS sub_orgs_enterprise_path ON "sub_orgs";
--> statement-breakpoint

CREATE TRIGGER sub_orgs_enterprise_path
	BEFORE INSERT ON "sub_orgs"
	FOR EACH ROW
	EXECUTE FUNCTION sub_orgs_set_enterprise_path();
--> statement-breakpoint

UPDATE "sub_orgs"
SET "path" = '/' || "id"
WHERE "path" IS NULL OR btrim("path") = '';