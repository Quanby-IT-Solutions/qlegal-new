-- Per-invite meeting link tokens for session guest invites (QSign/IEN meetings).
-- Each session_room_guest_invites row gets its own link secret (only the SHA-256 is stored),
-- so a link is bound to the email it was sent to. accepted_at / accepted_by_user_id record
-- the account that joined with the invite. Additive, nullable, idempotent; no backfill.
-- Apply BEFORE deploying the backend that reads/writes these columns.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE "session_room_guest_invites"
  ADD COLUMN IF NOT EXISTS "invite_token_hash" text,
  ADD COLUMN IF NOT EXISTS "invite_token_expires_at" timestamp,
  ADD COLUMN IF NOT EXISTS "accepted_at" timestamp,
  ADD COLUMN IF NOT EXISTS "accepted_by_user_id" text;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'session_room_guest_invites_accepted_by_user_id_fkey') THEN
    ALTER TABLE "session_room_guest_invites"
      ADD CONSTRAINT "session_room_guest_invites_accepted_by_user_id_fkey"
      FOREIGN KEY ("accepted_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS "session_room_guest_invites_invite_token_hash_uidx"
  ON "session_room_guest_invites" ("invite_token_hash") WHERE "invite_token_hash" IS NOT NULL;
COMMIT;
