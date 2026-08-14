-- FIL-1 / FILE-01: durable ClamAV work queue and terminal scan-error state.
-- Existing pending rows were uploaded before a worker existed. They must be
-- explicitly distinguishable from scanned-clean files, so preserve them as skipped.
ALTER TABLE "file_objects"
  DROP CONSTRAINT IF EXISTS "file_objects_virus_scan_status_check";

ALTER TABLE "file_objects"
  ADD CONSTRAINT "file_objects_virus_scan_status_check"
  CHECK ("virus_scan_status" IN ('pending', 'clean', 'infected', 'error', 'skipped'));

CREATE TABLE IF NOT EXISTS "file_scan_jobs" (
  "id" serial PRIMARY KEY,
  "file_object_id" text NOT NULL UNIQUE REFERENCES "file_objects"("id") ON DELETE CASCADE,
  "status" text NOT NULL DEFAULT 'queued' CHECK ("status" IN ('queued', 'processing', 'retry', 'complete', 'failed')),
  "attempts" integer NOT NULL DEFAULT 0 CHECK ("attempts" >= 0),
  "available_at" timestamp NOT NULL DEFAULT NOW(),
  "locked_at" timestamp,
  "last_error" text,
  "completed_at" timestamp,
  "created_at" timestamp NOT NULL DEFAULT NOW(),
  "updated_at" timestamp NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "file_scan_jobs_claim_idx"
  ON "file_scan_jobs" ("status", "available_at");

UPDATE "file_objects"
SET "virus_scan_status" = 'skipped'
WHERE "virus_scan_status" = 'pending';
