-- Enterprise trial application wizard (public /register?type=enterprise)
CREATE TABLE IF NOT EXISTS "enterprise_applications" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"sales_lead_id" integer,
	"status" text DEFAULT 'new' NOT NULL,
	"registered_corporate_name" text NOT NULL,
	"trade_dba_name" text,
	"sec_dti_registration_number" text NOT NULL,
	"tin" text NOT NULL,
	"tax_registration_type" text NOT NULL,
	"registered_head_office_address" text NOT NULL,
	"primary_corporate_website" text NOT NULL,
	"whitelisted_email_domains" text NOT NULL,
	"signatory_full_name" text NOT NULL,
	"signatory_corporate_title" text NOT NULL,
	"signatory_email" text NOT NULL,
	"signatory_phone" text NOT NULL,
	"signatory_id_type_and_number" text NOT NULL,
	"admin_full_name" text NOT NULL,
	"admin_corporate_title" text NOT NULL,
	"admin_email" text NOT NULL,
	"admin_phone" text NOT NULL,
	"primary_objective" text NOT NULL,
	"estimated_monthly_volume" text NOT NULL,
	"deployment_methods_json" jsonb NOT NULL,
	"in_house_legal_team_status" text NOT NULL,
	"training_schedule_option" text NOT NULL,
	"standard_slot_tuesday" boolean DEFAULT false NOT NULL,
	"standard_slot_thursday" boolean DEFAULT false NOT NULL,
	"standard_slot_saturday" boolean DEFAULT false NOT NULL,
	"custom_schedule_1" text,
	"custom_schedule_2" text,
	"custom_schedule_3" text,
	"approximate_attendees" text NOT NULL,
	"signature_data_url" text NOT NULL,
	"signatory_printed_name" text NOT NULL,
	"designated_corporate_title" text NOT NULL,
	"signed_at_date" text NOT NULL,
	"accepted_terms_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "enterprise_application_documents" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"application_id" text,
	"document_type" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"content_base64" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp
);

DO $$ BEGIN
	ALTER TABLE "enterprise_applications"
		ADD CONSTRAINT "enterprise_applications_sales_lead_id_sales_leads_id_fk"
		FOREIGN KEY ("sales_lead_id") REFERENCES "public"."sales_leads"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
	ALTER TABLE "enterprise_application_documents"
		ADD CONSTRAINT "enterprise_application_documents_application_id_enterprise_applications_id_fk"
		FOREIGN KEY ("application_id") REFERENCES "public"."enterprise_applications"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "enterprise_applications_sales_lead_id_idx" ON "enterprise_applications" ("sales_lead_id");
CREATE INDEX IF NOT EXISTS "enterprise_applications_status_idx" ON "enterprise_applications" ("status");
CREATE INDEX IF NOT EXISTS "enterprise_applications_created_at_idx" ON "enterprise_applications" ("created_at");
CREATE INDEX IF NOT EXISTS "enterprise_application_documents_application_id_idx" ON "enterprise_application_documents" ("application_id");
CREATE INDEX IF NOT EXISTS "enterprise_application_documents_expires_at_idx" ON "enterprise_application_documents" ("expires_at");
