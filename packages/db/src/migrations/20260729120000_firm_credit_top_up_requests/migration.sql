CREATE TABLE IF NOT EXISTS "firm_credit_top_up_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"sub_org_id" text NOT NULL,
	"requested_by_user_id" text NOT NULL,
	"requested_credits" integer NOT NULL,
	"quoted_credits" integer,
	"note" text,
	"amount_php" integer,
	"currency" text DEFAULT 'PHP' NOT NULL,
	"status" text DEFAULT 'pending_quote' NOT NULL,
	"payment_intent_id" text,
	"payment_reference" text,
	"quoted_by_user_id" text,
	"quoted_at" timestamp,
	"reviewed_by_user_id" text,
	"reviewed_at" timestamp,
	"rejection_reason" text,
	"fulfilled_ledger_id" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
 ALTER TABLE "firm_credit_top_up_requests" ADD CONSTRAINT "firm_credit_top_up_requests_sub_org_id_sub_orgs_id_fk" FOREIGN KEY ("sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
 ALTER TABLE "firm_credit_top_up_requests" ADD CONSTRAINT "firm_credit_top_up_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
 ALTER TABLE "firm_credit_top_up_requests" ADD CONSTRAINT "firm_credit_top_up_requests_payment_intent_id_payment_intents_id_fk" FOREIGN KEY ("payment_intent_id") REFERENCES "public"."payment_intents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
 ALTER TABLE "firm_credit_top_up_requests" ADD CONSTRAINT "firm_credit_top_up_requests_quoted_by_user_id_users_id_fk" FOREIGN KEY ("quoted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
 ALTER TABLE "firm_credit_top_up_requests" ADD CONSTRAINT "firm_credit_top_up_requests_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
 ALTER TABLE "firm_credit_top_up_requests" ADD CONSTRAINT "firm_credit_top_up_requests_fulfilled_ledger_id_firm_wallet_ledger_id_fk" FOREIGN KEY ("fulfilled_ledger_id") REFERENCES "public"."firm_wallet_ledger"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

CREATE INDEX IF NOT EXISTS "firm_credit_top_up_requests_sub_org_idx" ON "firm_credit_top_up_requests" USING btree ("sub_org_id");
CREATE INDEX IF NOT EXISTS "firm_credit_top_up_requests_status_idx" ON "firm_credit_top_up_requests" USING btree ("status");
CREATE INDEX IF NOT EXISTS "firm_credit_top_up_requests_requested_by_idx" ON "firm_credit_top_up_requests" USING btree ("requested_by_user_id");
CREATE INDEX IF NOT EXISTS "firm_credit_top_up_requests_created_at_idx" ON "firm_credit_top_up_requests" USING btree ("created_at");
