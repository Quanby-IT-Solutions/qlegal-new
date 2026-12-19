-- Enterprise 100-Document Batch Notarization (Phase 1)
-- Idempotent migration safe for stg2 database.

ALTER TABLE "document_review_request_files"
  ADD COLUMN IF NOT EXISTS "document_category" text,
  ADD COLUMN IF NOT EXISTS "page_count" integer,
  ADD COLUMN IF NOT EXISTS "review_excluded" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "review_exclude_reason" text;

CREATE INDEX IF NOT EXISTS "document_review_request_files_category_idx"
  ON "document_review_request_files" ("review_request_id", "document_category");

CREATE TABLE IF NOT EXISTS "enterprise_category_layout_presets" (
  "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "sub_org_id" text NOT NULL REFERENCES "sub_orgs"("id") ON DELETE CASCADE,
  "category" text NOT NULL,
  "preset_name" text NOT NULL,
  "page_anchor" text NOT NULL DEFAULT 'last_page',
  "page_offset" integer NOT NULL DEFAULT 0,
  "reference_width_pt" double precision NOT NULL DEFAULT 612,
  "reference_height_pt" double precision NOT NULL DEFAULT 792,
  "fields_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_by_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "enterprise_category_layout_presets_sub_org_cat_name_uidx"
  ON "enterprise_category_layout_presets" ("sub_org_id", "category", "preset_name");

CREATE INDEX IF NOT EXISTS "enterprise_category_layout_presets_sub_org_cat_idx"
  ON "enterprise_category_layout_presets" ("sub_org_id", "category");

CREATE TABLE IF NOT EXISTS "batch_sealing_jobs" (
  "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "batch_run_id" text NOT NULL,
  "appointment_id" text NOT NULL REFERENCES "appointments"("id") ON DELETE CASCADE,
  "document_file_object_id" text NOT NULL REFERENCES "file_objects"("id") ON DELETE RESTRICT,
  "enp_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "enp_session_id" text,
  "assent_version_id" text NOT NULL,
  "status" text NOT NULL DEFAULT 'queued',
  "attempts" integer NOT NULL DEFAULT 0,
  "max_attempts" integer NOT NULL DEFAULT 3,
  "available_at" timestamp NOT NULL DEFAULT now(),
  "locked_at" timestamp,
  "completed_at" timestamp,
  "last_error" text,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "batch_sealing_jobs_claim_idx"
  ON "batch_sealing_jobs" ("status", "available_at");

CREATE INDEX IF NOT EXISTS "batch_sealing_jobs_batch_run_id_idx"
  ON "batch_sealing_jobs" ("batch_run_id");

CREATE UNIQUE INDEX IF NOT EXISTS "batch_sealing_jobs_run_doc_uidx"
  ON "batch_sealing_jobs" ("batch_run_id", "document_file_object_id");
