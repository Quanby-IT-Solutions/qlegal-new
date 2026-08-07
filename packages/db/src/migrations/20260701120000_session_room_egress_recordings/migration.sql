ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "recording_egress_id" text;--> statement-breakpoint
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "recording_started_at" timestamp;--> statement-breakpoint
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "recording_file_object_id" text;--> statement-breakpoint
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "recording_stopped_at" timestamp;--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "session_rooms" ADD CONSTRAINT "session_rooms_recording_file_object_id_file_objects_id_fk" FOREIGN KEY ("recording_file_object_id") REFERENCES "public"."file_objects"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
