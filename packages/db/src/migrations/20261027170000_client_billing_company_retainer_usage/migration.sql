ALTER TABLE "client_billing_accounts" ADD COLUMN IF NOT EXISTS "company_name" text;
--> statement-breakpoint
DROP INDEX IF EXISTS "client_billing_charges_appointment_uidx";
--> statement-breakpoint
DROP INDEX IF EXISTS "client_billing_charges_review_uidx";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_charges_appointment_uidx" ON "client_billing_charges" ("appointment_id") WHERE "kind" IN ('charge', 'retainer_usage') AND "appointment_id" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_charges_review_uidx" ON "client_billing_charges" ("document_review_request_id") WHERE "kind" IN ('charge', 'retainer_usage') AND "document_review_request_id" IS NOT NULL;
