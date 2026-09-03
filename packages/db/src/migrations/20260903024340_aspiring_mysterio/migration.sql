CREATE TABLE IF NOT EXISTS "session_presence_anchors" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"appointment_id" text NOT NULL,
	"enp_user_id" text NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"accuracy_meters" double precision,
	"location_verified" boolean DEFAULT false NOT NULL,
	"liveness_passed" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"captured_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "expected_session_signer_count" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "session_signer_roles" jsonb DEFAULT '["enp","principal"]' NOT NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "expected_session_signer_count" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "session_signer_roles" jsonb DEFAULT '["enp","principal"]' NOT NULL;--> statement-breakpoint
ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "signing_mode" text DEFAULT 'live' NOT NULL;--> statement-breakpoint
ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "expected_session_signer_count" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "session_signer_roles" jsonb DEFAULT '["enp","principal"]' NOT NULL;--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_fee_php" integer;--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "expected_session_signer_count" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "session_signer_roles" jsonb DEFAULT '["enp","principal"]' NOT NULL;--> statement-breakpoint
ALTER TABLE "enp_partner_applications" ADD COLUMN IF NOT EXISTS "sub_org_id" text;--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "token_purchase_supplement_acknowledged_at" timestamp;--> statement-breakpoint
ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "principal_signing_invite_sent_at" timestamp;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "session_presence_anchor_appointment_uq" ON "session_presence_anchors" ("appointment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "session_presence_anchor_enp_idx" ON "session_presence_anchors" ("enp_user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "session_presence_anchor_captured_at_idx" ON "session_presence_anchors" ("captured_at");--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_partner_applications" ADD CONSTRAINT "enp_partner_applications_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE SET NULL ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "session_presence_anchors" ADD CONSTRAINT "session_presence_anchors_appointment_id_appointments_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE CASCADE ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "session_presence_anchors" ADD CONSTRAINT "session_presence_anchors_enp_user_id_users_id_fkey" FOREIGN KEY ("enp_user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
