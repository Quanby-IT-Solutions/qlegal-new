ALTER TABLE "meeting_signature_requests" ADD COLUMN IF NOT EXISTS "presence_mode" text DEFAULT 'remote' NOT NULL;
ALTER TABLE "session_room_guest_invites" ADD COLUMN IF NOT EXISTS "presence_mode" text;
ALTER TABLE "session_room_guest_invites" ADD COLUMN IF NOT EXISTS "invite_token_hash" text;
ALTER TABLE "session_room_guest_invites" ADD COLUMN IF NOT EXISTS "invite_expires_at" timestamp;

-- Pure IEN appointments: all signers are in person.
UPDATE "meeting_signature_requests" AS msr
SET "presence_mode" = 'in_person'
FROM "appointments" AS a
WHERE a."id" = msr."appointment_id"
  AND a."session_mode" = 'in_person';

-- Hybrid: notary + principal default to office presence.
UPDATE "meeting_signature_requests" AS msr
SET "presence_mode" = 'in_person'
FROM "appointments" AS a
WHERE a."id" = msr."appointment_id"
  AND a."session_mode" = 'hybrid'
  AND msr."signer_role" IN ('notary', 'principal');
