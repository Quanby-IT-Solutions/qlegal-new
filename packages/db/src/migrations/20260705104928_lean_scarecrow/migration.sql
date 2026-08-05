ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "settlement_status" text DEFAULT 'not_applicable' NOT NULL;--> statement-breakpoint
ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "settlement_due_at" timestamp;--> statement-breakpoint
ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "settled_at" timestamp;--> statement-breakpoint
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "recording_egress_id" text;--> statement-breakpoint
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "recording_started_at" timestamp;--> statement-breakpoint
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "recording_file_object_id" text;--> statement-breakpoint
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "recording_stopped_at" timestamp;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_intents_settlement_status_due_idx" ON "payment_intents" ("settlement_status","settlement_due_at");--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "session_rooms" ADD CONSTRAINT "session_rooms_recording_file_object_id_file_objects_id_fkey" FOREIGN KEY ("recording_file_object_id") REFERENCES "file_objects"("id") ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
