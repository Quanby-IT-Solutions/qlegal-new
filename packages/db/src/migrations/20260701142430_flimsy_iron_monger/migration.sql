CREATE TABLE IF NOT EXISTS "session_room_guest_invites" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"session_room_id" text NOT NULL,
	"invitee_email" text NOT NULL,
	"invitee_user_id" text,
	"invited_by_user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "quicksign_projects" DROP CONSTRAINT IF EXISTS "quicksign_projects_appointment_id_key";
--> statement-breakpoint
ALTER TABLE "quicksign_projects" DROP CONSTRAINT IF EXISTS "quicksign_projects_appointment_id_unique";
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "quicksign_projects_appointment_id_idx" ON "quicksign_projects" ("appointment_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "session_room_guest_invites_room_email_uidx" ON "session_room_guest_invites" ("session_room_id","invitee_email");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "session_room_guest_invites_user_id_idx" ON "session_room_guest_invites" ("invitee_user_id");
--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "session_room_guest_invites" ADD CONSTRAINT "session_room_guest_invites_Jv1aDJpWd7qv_fkey" FOREIGN KEY ("session_room_id") REFERENCES "session_rooms"("id") ON DELETE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "session_room_guest_invites" ADD CONSTRAINT "session_room_guest_invites_invitee_user_id_users_id_fkey" FOREIGN KEY ("invitee_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "session_room_guest_invites" ADD CONSTRAINT "session_room_guest_invites_invited_by_user_id_users_id_fkey" FOREIGN KEY ("invited_by_user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
