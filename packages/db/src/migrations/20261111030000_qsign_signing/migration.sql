-- In-house signing fields, audit events, and the per-row signing provider.
-- created_at / updated_at defaults use now() to match Drizzle defaultNow().
-- Inserts and updates pass a JS Date from the application. This file has no now() in DML.

ALTER TABLE "quicksign_projects"
	ADD COLUMN IF NOT EXISTS "signing_provider" text;
--> statement-breakpoint

ALTER TABLE "quicksign_projects"
	ADD COLUMN IF NOT EXISTS "notarized_pdf_sha256" text;
--> statement-breakpoint

ALTER TABLE "quicksign_projects"
	ADD COLUMN IF NOT EXISTS "sealed_at" timestamp;
--> statement-breakpoint

ALTER TABLE "quicksign_projects"
	DROP CONSTRAINT IF EXISTS "quicksign_projects_signing_provider_chk";
--> statement-breakpoint

ALTER TABLE "quicksign_projects"
	ADD CONSTRAINT "quicksign_projects_signing_provider_chk"
	CHECK ("signing_provider" IS NULL OR "signing_provider" IN ('doconchain', 'docusign', 'qsign'));
--> statement-breakpoint

ALTER TABLE "meeting_signature_requests"
	ADD COLUMN IF NOT EXISTS "signing_provider" text;
--> statement-breakpoint

ALTER TABLE "meeting_signature_requests"
	DROP CONSTRAINT IF EXISTS "meeting_sig_req_signing_provider_chk";
--> statement-breakpoint

ALTER TABLE "meeting_signature_requests"
	ADD CONSTRAINT "meeting_sig_req_signing_provider_chk"
	CHECK ("signing_provider" IS NULL OR "signing_provider" IN ('doconchain', 'docusign', 'qsign'));
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "signing_document_fields" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"quicksign_project_id" text,
	"appointment_id" text,
	"document_file_object_id" text,
	"quicksign_signer_id" text,
	"signer_user_id" text,
	"role" text NOT NULL,
	"type" text NOT NULL,
	"page" integer NOT NULL,
	"x" double precision NOT NULL,
	"y" double precision NOT NULL,
	"width" double precision NOT NULL,
	"height" double precision NOT NULL,
	"rotation" integer DEFAULT 0 NOT NULL,
	"label" text,
	"signature_value" text,
	"signature_type" text,
	"signed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "signing_document_fields"
		ADD CONSTRAINT "signing_document_fields_quicksign_project_id_quicksign_projects_id_fk"
		FOREIGN KEY ("quicksign_project_id") REFERENCES "quicksign_projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "signing_document_fields"
		ADD CONSTRAINT "signing_document_fields_appointment_id_appointments_id_fk"
		FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "signing_document_fields"
		ADD CONSTRAINT "signing_document_fields_document_file_object_id_file_objects_id_fk"
		FOREIGN KEY ("document_file_object_id") REFERENCES "file_objects"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "signing_document_fields"
		ADD CONSTRAINT "signing_document_fields_quicksign_signer_id_quicksign_signers_id_fk"
		FOREIGN KEY ("quicksign_signer_id") REFERENCES "quicksign_signers"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "signing_document_fields"
		ADD CONSTRAINT "signing_document_fields_signer_user_id_users_id_fk"
		FOREIGN KEY ("signer_user_id") REFERENCES "users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "signing_document_fields_quicksign_project_id_idx"
	ON "signing_document_fields" ("quicksign_project_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "signing_document_fields_appointment_doc_idx"
	ON "signing_document_fields" ("appointment_id", "document_file_object_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "signing_document_fields_quicksign_signer_id_idx"
	ON "signing_document_fields" ("quicksign_signer_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "signing_document_fields_signer_user_id_idx"
	ON "signing_document_fields" ("signer_user_id");
--> statement-breakpoint

ALTER TABLE "signing_document_fields"
	DROP CONSTRAINT IF EXISTS "signing_document_fields_role_chk";
--> statement-breakpoint

ALTER TABLE "signing_document_fields"
	ADD CONSTRAINT "signing_document_fields_role_chk"
	CHECK ("role" IN ('principal', 'witness', 'notary'));
--> statement-breakpoint

ALTER TABLE "signing_document_fields"
	DROP CONSTRAINT IF EXISTS "signing_document_fields_type_chk";
--> statement-breakpoint

ALTER TABLE "signing_document_fields"
	ADD CONSTRAINT "signing_document_fields_type_chk"
	CHECK ("type" IN ('signature', 'initials', 'date', 'text'));
--> statement-breakpoint

ALTER TABLE "signing_document_fields"
	DROP CONSTRAINT IF EXISTS "signing_document_fields_scope_chk";
--> statement-breakpoint

ALTER TABLE "signing_document_fields"
	ADD CONSTRAINT "signing_document_fields_scope_chk"
	CHECK (
		("quicksign_project_id" IS NOT NULL AND "appointment_id" IS NULL AND "document_file_object_id" IS NULL)
		OR ("quicksign_project_id" IS NULL AND "appointment_id" IS NOT NULL AND "document_file_object_id" IS NOT NULL)
	);
--> statement-breakpoint

ALTER TABLE "signing_document_fields"
	DROP CONSTRAINT IF EXISTS "signing_document_fields_signer_chk";
--> statement-breakpoint

ALTER TABLE "signing_document_fields"
	ADD CONSTRAINT "signing_document_fields_signer_chk"
	CHECK (("quicksign_signer_id" IS NOT NULL) <> ("signer_user_id" IS NOT NULL));
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "signing_audit_events" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"quicksign_project_id" text,
	"appointment_id" text,
	"document_file_object_id" text,
	"actor_user_id" text,
	"event" text NOT NULL,
	"assent_version_id" text,
	"client_timezone" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "signing_audit_events"
		ADD CONSTRAINT "signing_audit_events_quicksign_project_id_quicksign_projects_id_fk"
		FOREIGN KEY ("quicksign_project_id") REFERENCES "quicksign_projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "signing_audit_events"
		ADD CONSTRAINT "signing_audit_events_appointment_id_appointments_id_fk"
		FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "signing_audit_events"
		ADD CONSTRAINT "signing_audit_events_document_file_object_id_file_objects_id_fk"
		FOREIGN KEY ("document_file_object_id") REFERENCES "file_objects"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "signing_audit_events"
		ADD CONSTRAINT "signing_audit_events_actor_user_id_users_id_fk"
		FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "signing_audit_events_quicksign_project_id_idx"
	ON "signing_audit_events" ("quicksign_project_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "signing_audit_events_appointment_doc_idx"
	ON "signing_audit_events" ("appointment_id", "document_file_object_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "signing_audit_events_actor_user_id_idx"
	ON "signing_audit_events" ("actor_user_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "signing_audit_events_created_at_idx"
	ON "signing_audit_events" ("created_at");
--> statement-breakpoint

ALTER TABLE "signing_audit_events"
	DROP CONSTRAINT IF EXISTS "signing_audit_events_event_chk";
--> statement-breakpoint

ALTER TABLE "signing_audit_events"
	ADD CONSTRAINT "signing_audit_events_event_chk"
	CHECK ("event" IN ('field_placed', 'field_signed', 'assent_accepted', 'declined', 'completed', 'notarized', 'sealed'));
--> statement-breakpoint

ALTER TABLE "signing_audit_events"
	DROP CONSTRAINT IF EXISTS "signing_audit_events_scope_chk";
--> statement-breakpoint

ALTER TABLE "signing_audit_events"
	ADD CONSTRAINT "signing_audit_events_scope_chk"
	CHECK (
		("quicksign_project_id" IS NOT NULL AND "appointment_id" IS NULL AND "document_file_object_id" IS NULL)
		OR ("quicksign_project_id" IS NULL AND "appointment_id" IS NOT NULL AND "document_file_object_id" IS NOT NULL)
	);
