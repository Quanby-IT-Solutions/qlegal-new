-- Google Calendar: per-user OAuth connections, idempotent event links, and durable sync queue.
CREATE TABLE IF NOT EXISTS "google_calendar_connections" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	"user_id" text NOT NULL UNIQUE,
	"google_account_id" text,
	"google_email" text,
	"refresh_token_encrypted" text NOT NULL,
	"scopes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"selected_calendar_id" text,
	"selected_calendar_name" text,
	"selected_calendar_time_zone" text,
	"status" text DEFAULT 'connected' NOT NULL,
	"last_validated_at" timestamp,
	"last_error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "google_calendar_oauth_states" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	"state_hash" text NOT NULL UNIQUE,
	"user_id" text NOT NULL,
	"return_path" text DEFAULT '/settings' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"consumed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "google_calendar_event_links" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	"appointment_id" text NOT NULL UNIQUE,
	"connection_id" text NOT NULL,
	"calendar_id" text NOT NULL,
	"event_id" text NOT NULL,
	"event_etag" text,
	"status" text DEFAULT 'active' NOT NULL,
	"last_synced_at" timestamp,
	"last_error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "google_calendar_jobs" (
	"id" serial PRIMARY KEY,
	"appointment_id" text NOT NULL,
	"operation" text NOT NULL,
	"idempotency_key" text NOT NULL UNIQUE,
	"status" text DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp DEFAULT now() NOT NULL,
	"locked_at" timestamp,
	"last_error" text,
	"completed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "google_calendar_connections_status_idx" ON "google_calendar_connections" ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "google_calendar_oauth_states_expiry_idx" ON "google_calendar_oauth_states" ("expires_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "google_calendar_event_links_connection_idx" ON "google_calendar_event_links" ("connection_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "google_calendar_event_links_event_idx" ON "google_calendar_event_links" ("calendar_id", "event_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "google_calendar_jobs_claim_idx" ON "google_calendar_jobs" ("status", "available_at");
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "google_calendar_connections"
		ADD CONSTRAINT "google_calendar_connections_user_id_users_id_fkey"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "google_calendar_oauth_states"
		ADD CONSTRAINT "google_calendar_oauth_states_user_id_users_id_fkey"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "google_calendar_event_links"
		ADD CONSTRAINT "google_calendar_event_links_appointment_id_appointments_id_fkey"
		FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "google_calendar_event_links"
		ADD CONSTRAINT "google_calendar_event_links_connection_id_google_calendar_connections_id_fkey"
		FOREIGN KEY ("connection_id") REFERENCES "google_calendar_connections"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "google_calendar_jobs"
		ADD CONSTRAINT "google_calendar_jobs_appointment_id_appointments_id_fkey"
		FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
