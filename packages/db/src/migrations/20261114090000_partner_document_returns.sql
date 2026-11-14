-- Phase 3 only. Apply through the normal reviewed schema rollout; no backfill touches files.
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
