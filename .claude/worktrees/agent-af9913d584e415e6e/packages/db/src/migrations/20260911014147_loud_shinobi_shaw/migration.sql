CREATE TABLE "adobe_sign_sub_org_credentials" (
	"sub_org_id" text PRIMARY KEY,
	"oauth_client_id" text NOT NULL,
	"oauth_client_secret_encrypted" text NOT NULL,
	"oauth_refresh_token_encrypted" text,
	"api_base_url" text NOT NULL,
	"client_secret_last4" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "doconchain_api_tokens" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"email" text NOT NULL,
	"client_key_fingerprint" text NOT NULL,
	"token_encrypted" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "google_calendar_connections" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text NOT NULL UNIQUE,
	"google_account_id" text,
	"google_email" text,
	"refresh_token_encrypted" text NOT NULL,
	"scopes" jsonb DEFAULT '[]' NOT NULL,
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
CREATE TABLE "google_calendar_event_links" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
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
CREATE TABLE "google_calendar_jobs" (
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
CREATE TABLE "google_calendar_oauth_states" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"state_hash" text NOT NULL UNIQUE,
	"user_id" text NOT NULL,
	"return_path" text DEFAULT '/settings' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"consumed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "appointment_documents" ADD COLUMN "session_signer_slots" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "client_recording_requested" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "enp_recording_requested" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "reassignment_closed_at" timestamp;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "session_signer_slots" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "parent_appointment_id" text;--> statement-breakpoint
ALTER TABLE "document_review_request_files" ADD COLUMN "session_signer_slots" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN "client_recording_requested" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN "enp_recording_requested" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN "session_signer_slots" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN "sub_org_joined_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "meeting_signature_requests" ADD COLUMN "scheduled_at" timestamp;--> statement-breakpoint
CREATE INDEX "adobe_sign_sub_org_credentials_updated_at_idx" ON "adobe_sign_sub_org_credentials" ("updated_at");--> statement-breakpoint
CREATE INDEX "appointments_parent_appointment_id_idx" ON "appointments" ("parent_appointment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "doconchain_api_tokens_email_client_fp_uidx" ON "doconchain_api_tokens" ("email","client_key_fingerprint");--> statement-breakpoint
CREATE INDEX "doconchain_api_tokens_expires_at_idx" ON "doconchain_api_tokens" ("expires_at");--> statement-breakpoint
CREATE INDEX "google_calendar_connections_status_idx" ON "google_calendar_connections" ("status");--> statement-breakpoint
CREATE INDEX "google_calendar_event_links_connection_idx" ON "google_calendar_event_links" ("connection_id");--> statement-breakpoint
CREATE INDEX "google_calendar_event_links_event_idx" ON "google_calendar_event_links" ("calendar_id","event_id");--> statement-breakpoint
CREATE INDEX "google_calendar_jobs_claim_idx" ON "google_calendar_jobs" ("status","available_at");--> statement-breakpoint
CREATE INDEX "google_calendar_oauth_states_expiry_idx" ON "google_calendar_oauth_states" ("expires_at");--> statement-breakpoint
ALTER TABLE "adobe_sign_sub_org_credentials" ADD CONSTRAINT "adobe_sign_sub_org_credentials_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_parent_appointment_id_appointments_id_fkey" FOREIGN KEY ("parent_appointment_id") REFERENCES "appointments"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "google_calendar_connections" ADD CONSTRAINT "google_calendar_connections_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "google_calendar_event_links" ADD CONSTRAINT "google_calendar_event_links_appointment_id_appointments_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "google_calendar_event_links" ADD CONSTRAINT "google_calendar_event_links_zBjLmfWsPiRl_fkey" FOREIGN KEY ("connection_id") REFERENCES "google_calendar_connections"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "google_calendar_jobs" ADD CONSTRAINT "google_calendar_jobs_appointment_id_appointments_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "google_calendar_oauth_states" ADD CONSTRAINT "google_calendar_oauth_states_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;