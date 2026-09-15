ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "meeting_paused_at" timestamp;--> statement-breakpoint
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "meeting_paused_by_user_id" text;--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "session_rooms" ADD CONSTRAINT "session_rooms_meeting_paused_by_user_id_users_id_fk" FOREIGN KEY ("meeting_paused_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
