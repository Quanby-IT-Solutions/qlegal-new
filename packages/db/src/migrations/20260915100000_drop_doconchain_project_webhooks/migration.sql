-- Undo DocOnChain project webhook columns/table if a prior env already applied them.
DROP TABLE IF EXISTS "doconchain_webhook_events";
DROP INDEX IF EXISTS "quicksign_projects_doconchain_remote_status_idx";
ALTER TABLE "quicksign_projects" DROP COLUMN IF EXISTS "doconchain_remote_status";
ALTER TABLE "quicksign_projects" DROP COLUMN IF EXISTS "doconchain_webhook_received_at";
ALTER TABLE "quicksign_projects" DROP COLUMN IF EXISTS "doconchain_last_event_id";
