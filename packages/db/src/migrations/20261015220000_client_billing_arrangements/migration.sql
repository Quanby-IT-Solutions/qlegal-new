CREATE TABLE IF NOT EXISTS "client_billing_accounts" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"enp_user_id" text NOT NULL,
	"workspace_sub_org_id" text,
	"client_user_id" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"terms_days" integer DEFAULT 30 NOT NULL,
	"credit_limit_php" integer,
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
	"previous_balance_php" integer DEFAULT 0 NOT NULL,
	"new_charges_php" integer DEFAULT 0 NOT NULL,
	"payments_php" integer DEFAULT 0 NOT NULL,
	"total_due_php" integer NOT NULL,
	"status" text DEFAULT 'issued' NOT NULL,
	"issued_at" timestamp DEFAULT now() NOT NULL,
	"due_at" timestamp NOT NULL,
	"paid_at" timestamp,
	"reminder_sent_at" timestamp,
	"overdue_notified_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "client_billing_statements_account_id_client_billing_accounts_id_fkey" FOREIGN KEY ("account_id") REFERENCES "client_billing_accounts"("id") ON DELETE CASCADE
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_statements_account_period_uidx" ON "client_billing_statements" ("account_id", "period_start");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_billing_statements_status_idx" ON "client_billing_statements" ("status", "due_at");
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
	"voided_at" timestamp,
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
CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_charges_appointment_uidx" ON "client_billing_charges" ("appointment_id") WHERE "kind" = 'charge';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "client_billing_payments" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"account_id" text NOT NULL,
	"statement_id" text NOT NULL,
	"amount_php" integer NOT NULL,
	"method" text NOT NULL,
	"reference_no" text,
	"proof_file_object_id" text,
	"status" text DEFAULT 'submitted' NOT NULL,
	"reject_reason" text,
	"submitted_by_user_id" text,
	"confirmed_by_user_id" text,
	"confirmed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "client_billing_payments_account_id_client_billing_accounts_id_fkey" FOREIGN KEY ("account_id") REFERENCES "client_billing_accounts"("id") ON DELETE CASCADE,
	CONSTRAINT "client_billing_payments_statement_id_client_billing_statements_id_fkey" FOREIGN KEY ("statement_id") REFERENCES "client_billing_statements"("id") ON DELETE CASCADE,
	CONSTRAINT "client_billing_payments_proof_file_object_id_file_objects_id_fkey" FOREIGN KEY ("proof_file_object_id") REFERENCES "file_objects"("id") ON DELETE SET NULL,
	CONSTRAINT "client_billing_payments_submitted_by_user_id_users_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL,
	CONSTRAINT "client_billing_payments_confirmed_by_user_id_users_id_fkey" FOREIGN KEY ("confirmed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_billing_payments_statement_idx" ON "client_billing_payments" ("statement_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_billing_payments_account_idx" ON "client_billing_payments" ("account_id", "status");
