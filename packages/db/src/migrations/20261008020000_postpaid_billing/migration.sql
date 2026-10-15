ALTER TABLE "platform_module_flags" ADD COLUMN IF NOT EXISTS "postpaid_billing_enabled" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "client_token_wallets" ADD COLUMN IF NOT EXISTS "postpaid_unbilled_tokens" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "client_token_wallets" ADD COLUMN IF NOT EXISTS "postpaid_suspended_at" timestamp;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "postpaid_statements" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"workspace_sub_org_id" text NOT NULL,
	"period_start" timestamp NOT NULL,
	"period_end" timestamp NOT NULL,
	"usage_tokens" integer NOT NULL,
	"amount_php" integer NOT NULL,
	"status" text DEFAULT 'pending_issue' NOT NULL,
	"payment_intent_id" text,
	"billeroo_invoice_reference" text,
	"issued_at" timestamp,
	"due_at" timestamp,
	"paid_at" timestamp,
	"settled_at" timestamp,
	"reminder_sent_at" timestamp,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "postpaid_statements_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
	CONSTRAINT "postpaid_statements_workspace_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("workspace_sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE CASCADE,
	CONSTRAINT "postpaid_statements_payment_intent_id_payment_intents_id_fkey" FOREIGN KEY ("payment_intent_id") REFERENCES "payment_intents"("id") ON DELETE SET NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "postpaid_statements_wallet_period_uidx" ON "postpaid_statements" ("user_id", "workspace_sub_org_id", "period_start");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "postpaid_statements_status_idx" ON "postpaid_statements" ("status", "due_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "postpaid_statements_payment_intent_idx" ON "postpaid_statements" ("payment_intent_id");
--> statement-breakpoint
ALTER TABLE "client_token_ledger" ADD COLUMN IF NOT EXISTS "postpaid_tokens" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "client_token_ledger" ADD COLUMN IF NOT EXISTS "postpaid_statement_id" text;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "client_token_ledger"
		ADD CONSTRAINT "client_token_ledger_postpaid_statement_id_postpaid_statements_id_fkey"
		FOREIGN KEY ("postpaid_statement_id") REFERENCES "postpaid_statements"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_token_ledger_postpaid_idx" ON "client_token_ledger" ("user_id", "workspace_sub_org_id", "postpaid_statement_id");
