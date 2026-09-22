ALTER TABLE "sales_prepared_enterprise_forms"
	ALTER COLUMN "sales_lead_id" DROP NOT NULL;

ALTER TABLE "sales_prepared_enterprise_forms"
	ADD COLUMN IF NOT EXISTS "conversation_id" text;

ALTER TABLE "sales_prepared_enterprise_forms"
	ADD COLUMN IF NOT EXISTS "customer_user_id" text;

DO $$ BEGIN
	ALTER TABLE "sales_prepared_enterprise_forms"
		ADD CONSTRAINT "sales_prepared_enterprise_forms_conversation_id_dm_conversations_id_fk"
		FOREIGN KEY ("conversation_id") REFERENCES "public"."dm_conversations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
	ALTER TABLE "sales_prepared_enterprise_forms"
		ADD CONSTRAINT "sales_prepared_enterprise_forms_customer_user_id_users_id_fk"
		FOREIGN KEY ("customer_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DROP INDEX IF EXISTS "sales_prepared_enterprise_forms_sales_lead_id_uidx";

CREATE UNIQUE INDEX IF NOT EXISTS "sales_prepared_enterprise_forms_sales_lead_id_uidx"
	ON "sales_prepared_enterprise_forms" ("sales_lead_id")
	WHERE "sales_lead_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "sales_prepared_enterprise_forms_conversation_id_uidx"
	ON "sales_prepared_enterprise_forms" ("conversation_id")
	WHERE "conversation_id" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "sales_prepared_enterprise_forms_customer_user_id_idx"
	ON "sales_prepared_enterprise_forms" ("customer_user_id");
