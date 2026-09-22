ALTER TABLE "enterprise_application_documents"
	ADD COLUMN IF NOT EXISTS "prepared_form_id" text;

DO $$ BEGIN
	ALTER TABLE "enterprise_application_documents"
		ADD CONSTRAINT "enterprise_application_documents_prepared_form_id_sales_prepared_enterprise_forms_id_fk"
		FOREIGN KEY ("prepared_form_id") REFERENCES "public"."sales_prepared_enterprise_forms"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "enterprise_application_documents_prepared_form_id_idx"
	ON "enterprise_application_documents" ("prepared_form_id");

CREATE UNIQUE INDEX IF NOT EXISTS "enterprise_application_documents_prepared_form_type_uidx"
	ON "enterprise_application_documents" ("prepared_form_id", "document_type")
	WHERE "prepared_form_id" IS NOT NULL;
