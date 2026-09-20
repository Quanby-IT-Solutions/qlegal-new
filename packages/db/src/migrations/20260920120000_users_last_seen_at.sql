-- ENP live presence: last WebSocket heartbeat.
ALTER TABLE "users"
	ADD COLUMN IF NOT EXISTS "last_seen_at" timestamp;
