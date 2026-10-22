-- Hold the next REN 30-minute block until the client pays ₱50.
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "extension_requested_at" timestamp;
