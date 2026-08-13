-- Meeting duration token blocks (1 ENP token per 30 minutes).
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "time_blocks_charged" integer DEFAULT 0 NOT NULL;
