-- Re-enable DocOnChain project webhooks (dropped by 20260915100000_drop_doconchain_project_webhooks).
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
 IF NOT EXISTS (
  SELECT 1 FROM pg_constraint
  WHERE conrelid = 'public.doconchain_webhook_events'::regclass
   AND confrelid = 'public.quicksign_projects'::regclass
   AND contype = 'f'
 ) THEN
  ALTER TABLE "doconchain_webhook_events" ADD CONSTRAINT "doconchain_webhook_events_quicksign_project_id_quicksign_projects_id_fk" FOREIGN KEY ("quicksign_project_id") REFERENCES "public"."quicksign_projects"("id") ON DELETE set null ON UPDATE no action;
 END IF;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_webhook_events_received_at_idx" ON "doconchain_webhook_events" ("received_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_webhook_events_project_uuid_idx" ON "doconchain_webhook_events" ("project_uuid");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_webhook_events_quicksign_project_id_idx" ON "doconchain_webhook_events" ("quicksign_project_id");
