ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "cancel_reason_code" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "appointments_cancel_reason_code_idx" ON "appointments" ("cancel_reason_code");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "appointments_status_cancelled_by_idx" ON "appointments" ("status","cancelled_by");
