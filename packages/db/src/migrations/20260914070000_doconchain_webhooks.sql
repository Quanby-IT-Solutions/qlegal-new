-- DocOnChain project webhooks: store remote status on quicksign + idempotent event log.
ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "doconchain_remote_status" text;
--> statement-breakpoint
ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "doconchain_webhook_received_at" timestamp;
--> statement-breakpoint
ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "doconchain_last_event_id" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "quicksign_projects_doconchain_remote_status_idx" ON "quicksign_projects" ("doconchain_remote_status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "doconchain_webhook_events" (
	"event_id" text PRIMARY KEY,
	"event_type" text NOT NULL,
	"delivery_id" text,
	"project_uuid" text,
	"project_status" text,
	"api_version" text,
	"payload_json" jsonb,
	"quicksign_project_id" text,
	"received_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "doconchain_webhook_events" ADD CONSTRAINT "doconchain_webhook_events_quicksign_project_id_quicksign_projects_id_fk" FOREIGN KEY ("quicksign_project_id") REFERENCES "public"."quicksign_projects"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_webhook_events_received_at_idx" ON "doconchain_webhook_events" ("received_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_webhook_events_project_uuid_idx" ON "doconchain_webhook_events" ("project_uuid");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_webhook_events_quicksign_project_id_idx" ON "doconchain_webhook_events" ("quicksign_project_id");
