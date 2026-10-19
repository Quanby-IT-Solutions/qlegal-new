ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_payment_channel" text DEFAULT 'altpaynet' NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "client_billing_accounts" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"enp_user_id" text NOT NULL,
	"workspace_sub_org_id" text,
	"client_user_id" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"terms_days" integer DEFAULT 30 NOT NULL,
	"notes" text,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "client_billing_accounts_enp_user_id_users_id_fkey" FOREIGN KEY ("enp_user_id") REFERENCES "users"("id") ON DELETE CASCADE,
	CONSTRAINT "client_billing_accounts_workspace_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("workspace_sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE SET NULL,
	CONSTRAINT "client_billing_accounts_client_user_id_users_id_fkey" FOREIGN KEY ("client_user_id") REFERENCES "users"("id") ON DELETE CASCADE,
	CONSTRAINT "client_billing_accounts_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_accounts_enp_client_uidx" ON "client_billing_accounts" ("enp_user_id", "client_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_billing_accounts_client_idx" ON "client_billing_accounts" ("client_user_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "client_billing_statements" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"account_id" text NOT NULL,
	"period_start" timestamp NOT NULL,
	"period_end" timestamp NOT NULL,
	"arrangement_php" integer DEFAULT 0 NOT NULL,
	"platform_due_php" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'issued' NOT NULL,
	"issued_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "client_billing_statements_account_id_client_billing_accounts_id_fkey" FOREIGN KEY ("account_id") REFERENCES "client_billing_accounts"("id") ON DELETE CASCADE
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_statements_account_period_uidx" ON "client_billing_statements" ("account_id", "period_start");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_billing_statements_status_idx" ON "client_billing_statements" ("status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "client_billing_charges" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"account_id" text NOT NULL,
	"appointment_id" text,
	"document_review_request_id" text,
	"kind" text DEFAULT 'charge' NOT NULL,
	"amount_php" integer NOT NULL,
	"description" text NOT NULL,
	"charged_at" timestamp DEFAULT now() NOT NULL,
	"statement_id" text,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "client_billing_charges_account_id_client_billing_accounts_id_fkey" FOREIGN KEY ("account_id") REFERENCES "client_billing_accounts"("id") ON DELETE CASCADE,
	CONSTRAINT "client_billing_charges_appointment_id_appointments_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE SET NULL,
	CONSTRAINT "client_billing_charges_document_review_request_id_fkey" FOREIGN KEY ("document_review_request_id") REFERENCES "document_review_requests"("id") ON DELETE SET NULL,
	CONSTRAINT "client_billing_charges_statement_id_client_billing_statements_id_fkey" FOREIGN KEY ("statement_id") REFERENCES "client_billing_statements"("id") ON DELETE SET NULL,
	CONSTRAINT "client_billing_charges_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_billing_charges_account_idx" ON "client_billing_charges" ("account_id", "statement_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_charges_appointment_uidx" ON "client_billing_charges" ("appointment_id") WHERE "kind" = 'charge' AND "appointment_id" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_charges_review_uidx" ON "client_billing_charges" ("document_review_request_id") WHERE "kind" = 'charge' AND "document_review_request_id" IS NOT NULL;
