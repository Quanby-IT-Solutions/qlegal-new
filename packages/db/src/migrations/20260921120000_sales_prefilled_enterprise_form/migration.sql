CREATE TABLE IF NOT EXISTS "sales_prepared_enterprise_forms" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"sales_lead_id" integer NOT NULL,
	"values_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"editable_field_keys_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"submitted_application_id" text,
	"created_by_user_id" text NOT NULL,
	"updated_by_user_id" text NOT NULL,
	"submitted_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "sales_prepared_enterprise_links" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"prepared_form_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"revoked_at" timestamp,
	"last_opened_at" timestamp,
	"submitted_at" timestamp,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
	ALTER TABLE "sales_prepared_enterprise_forms"
		ADD CONSTRAINT "sales_prepared_enterprise_forms_sales_lead_id_sales_leads_id_fk"
		FOREIGN KEY ("sales_lead_id") REFERENCES "public"."sales_leads"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
	ALTER TABLE "sales_prepared_enterprise_forms"
		ADD CONSTRAINT "sales_prepared_enterprise_forms_submitted_application_id_enterprise_applications_id_fk"
		FOREIGN KEY ("submitted_application_id") REFERENCES "public"."enterprise_applications"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
	ALTER TABLE "sales_prepared_enterprise_forms"
		ADD CONSTRAINT "sales_prepared_enterprise_forms_created_by_user_id_users_id_fk"
		FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
	ALTER TABLE "sales_prepared_enterprise_forms"
		ADD CONSTRAINT "sales_prepared_enterprise_forms_updated_by_user_id_users_id_fk"
		FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
	ALTER TABLE "sales_prepared_enterprise_links"
		ADD CONSTRAINT "sales_prepared_enterprise_links_prepared_form_id_sales_prepared_enterprise_forms_id_fk"
		FOREIGN KEY ("prepared_form_id") REFERENCES "public"."sales_prepared_enterprise_forms"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
	ALTER TABLE "sales_prepared_enterprise_links"
		ADD CONSTRAINT "sales_prepared_enterprise_links_created_by_user_id_users_id_fk"
		FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "sales_prepared_enterprise_forms_sales_lead_id_idx"
	ON "sales_prepared_enterprise_forms" ("sales_lead_id");
CREATE INDEX IF NOT EXISTS "sales_prepared_enterprise_forms_status_idx"
	ON "sales_prepared_enterprise_forms" ("status");
CREATE INDEX IF NOT EXISTS "sales_prepared_enterprise_forms_submitted_application_id_idx"
	ON "sales_prepared_enterprise_forms" ("submitted_application_id");
CREATE UNIQUE INDEX IF NOT EXISTS "sales_prepared_enterprise_links_token_hash_uidx"
	ON "sales_prepared_enterprise_links" ("token_hash");
CREATE INDEX IF NOT EXISTS "sales_prepared_enterprise_links_prepared_form_id_idx"
	ON "sales_prepared_enterprise_links" ("prepared_form_id");
CREATE INDEX IF NOT EXISTS "sales_prepared_enterprise_links_expires_at_idx"
	ON "sales_prepared_enterprise_links" ("expires_at");
CREATE UNIQUE INDEX IF NOT EXISTS "sales_prepared_enterprise_links_one_pending_uidx"
	ON "sales_prepared_enterprise_links" ("prepared_form_id")
	WHERE "revoked_at" IS NULL AND "submitted_at" IS NULL;
