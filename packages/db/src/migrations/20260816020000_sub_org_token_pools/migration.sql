CREATE TABLE IF NOT EXISTS "sub_org_token_wallets" (
	"sub_org_id" text PRIMARY KEY NOT NULL,
	"available_tokens" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sub_org_token_allocation_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"sub_org_id" text NOT NULL,
	"requested_by_user_id" text NOT NULL,
	"requested_tokens" integer NOT NULL,
	"quoted_amount_php" integer,
	"quoted_by_user_id" text,
	"quoted_at" timestamp,
	"status" text DEFAULT 'pending' NOT NULL,
	"payment_intent_id" text,
	"rejected_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "enp_token_grant_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"sub_org_id" text NOT NULL,
	"enp_user_id" text NOT NULL,
	"requested_tokens" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_by_user_id" text,
	"decided_at" timestamp,
	"rejected_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sub_org_token_ledger" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"sub_org_id" text NOT NULL,
	"amount_tokens" integer NOT NULL,
	"balance_after_tokens" integer NOT NULL,
	"entry_type" text NOT NULL,
	"payment_intent_id" text,
	"allocation_request_id" text,
	"grant_request_id" text,
	"actor_user_id" text,
	"enp_user_id" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sub_org_token_allocation_requests_sub_org_id_idx" ON "sub_org_token_allocation_requests" ("sub_org_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sub_org_token_allocation_requests_status_idx" ON "sub_org_token_allocation_requests" ("status");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sub_org_token_allocation_requests_open_uidx" ON "sub_org_token_allocation_requests" ("sub_org_id") WHERE "status" IN ('pending', 'quoted');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sub_org_token_allocation_requests_payment_intent_idx" ON "sub_org_token_allocation_requests" ("payment_intent_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enp_token_grant_requests_sub_org_id_idx" ON "enp_token_grant_requests" ("sub_org_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enp_token_grant_requests_enp_user_id_idx" ON "enp_token_grant_requests" ("enp_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enp_token_grant_requests_status_idx" ON "enp_token_grant_requests" ("status");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "enp_token_grant_requests_open_uidx" ON "enp_token_grant_requests" ("enp_user_id") WHERE "status" = 'pending';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sub_org_token_ledger_sub_org_id_idx" ON "sub_org_token_ledger" ("sub_org_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sub_org_token_ledger_entry_type_idx" ON "sub_org_token_ledger" ("entry_type");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sub_org_token_ledger_payment_intent_uidx" ON "sub_org_token_ledger" ("payment_intent_id");
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "sub_org_token_wallets" ADD CONSTRAINT "sub_org_token_wallets_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "sub_org_token_allocation_requests" ADD CONSTRAINT "sub_org_token_allocation_requests_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "sub_org_token_allocation_requests" ADD CONSTRAINT "sub_org_token_allocation_requests_requested_by_user_id_users_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "sub_org_token_allocation_requests" ADD CONSTRAINT "sub_org_token_allocation_requests_quoted_by_user_id_users_id_fkey" FOREIGN KEY ("quoted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "sub_org_token_allocation_requests" ADD CONSTRAINT "sub_org_token_allocation_requests_payment_intent_id_payment_intents_id_fkey" FOREIGN KEY ("payment_intent_id") REFERENCES "public"."payment_intents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_token_grant_requests" ADD CONSTRAINT "enp_token_grant_requests_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_token_grant_requests" ADD CONSTRAINT "enp_token_grant_requests_enp_user_id_users_id_fkey" FOREIGN KEY ("enp_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_token_grant_requests" ADD CONSTRAINT "enp_token_grant_requests_decided_by_user_id_users_id_fkey" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "sub_org_token_ledger" ADD CONSTRAINT "sub_org_token_ledger_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "sub_org_token_ledger" ADD CONSTRAINT "sub_org_token_ledger_payment_intent_id_payment_intents_id_fkey" FOREIGN KEY ("payment_intent_id") REFERENCES "public"."payment_intents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "sub_org_token_ledger" ADD CONSTRAINT "sub_org_token_ledger_allocation_request_id_sub_org_token_allocation_requests_id_fkey" FOREIGN KEY ("allocation_request_id") REFERENCES "public"."sub_org_token_allocation_requests"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "sub_org_token_ledger" ADD CONSTRAINT "sub_org_token_ledger_grant_request_id_enp_token_grant_requests_id_fkey" FOREIGN KEY ("grant_request_id") REFERENCES "public"."enp_token_grant_requests"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "sub_org_token_ledger" ADD CONSTRAINT "sub_org_token_ledger_actor_user_id_users_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "sub_org_token_ledger" ADD CONSTRAINT "sub_org_token_ledger_enp_user_id_users_id_fkey" FOREIGN KEY ("enp_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
