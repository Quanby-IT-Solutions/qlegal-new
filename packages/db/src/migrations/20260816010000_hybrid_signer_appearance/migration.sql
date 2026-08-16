ALTER TABLE "meeting_signature_requests" ADD COLUMN IF NOT EXISTS "appearance_mode" text;
--> statement-breakpoint
ALTER TABLE "session_room_guest_invites" ADD COLUMN IF NOT EXISTS "appearance_mode" text;
--> statement-breakpoint
UPDATE "enp_profiles"
SET "directory_offered_modes" = array_append("directory_offered_modes", 'hybrid')
WHERE "directory_offered_modes" @> ARRAY['remote'::text, 'in_person'::text]
  AND NOT ('hybrid' = ANY("directory_offered_modes"));
