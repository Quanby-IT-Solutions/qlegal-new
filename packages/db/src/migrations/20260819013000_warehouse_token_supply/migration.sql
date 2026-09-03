CREATE TABLE IF NOT EXISTS "warehouse_token_wallets" (
	"id" text PRIMARY KEY DEFAULT 'default' NOT NULL,
	"available_tokens" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "platform_token_wallets" (
	"id" text PRIMARY KEY DEFAULT 'notarioph' NOT NULL,
	"available_tokens" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "platform_token_supply_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"requested_by_user_id" text NOT NULL,
	"requested_tokens" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_by_user_id" text,
	"decided_at" timestamp,
	"rejected_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "warehouse_token_ledger" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"amount_tokens" integer NOT NULL,
	"balance_after_tokens" integer NOT NULL,
	"entry_type" text NOT NULL,
	"supply_request_id" text,
	"actor_user_id" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "platform_token_ledger" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"amount_tokens" integer NOT NULL,
	"balance_after_tokens" integer NOT NULL,
	"entry_type" text NOT NULL,
	"supply_request_id" text,
	"allocation_request_id" text,
	"actor_user_id" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "platform_token_supply_requests" ADD CONSTRAINT "platform_token_supply_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "platform_token_supply_requests" ADD CONSTRAINT "platform_token_supply_requests_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "warehouse_token_ledger" ADD CONSTRAINT "warehouse_token_ledger_supply_request_id_platform_token_supply_requests_id_fk" FOREIGN KEY ("supply_request_id") REFERENCES "public"."platform_token_supply_requests"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "warehouse_token_ledger" ADD CONSTRAINT "warehouse_token_ledger_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "platform_token_ledger" ADD CONSTRAINT "platform_token_ledger_supply_request_id_platform_token_supply_requests_id_fk" FOREIGN KEY ("supply_request_id") REFERENCES "public"."platform_token_supply_requests"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "platform_token_ledger" ADD CONSTRAINT "platform_token_ledger_allocation_request_id_sub_org_token_allocation_requests_id_fk" FOREIGN KEY ("allocation_request_id") REFERENCES "public"."sub_org_token_allocation_requests"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "platform_token_ledger" ADD CONSTRAINT "platform_token_ledger_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "platform_token_supply_requests_status_idx" ON "platform_token_supply_requests" USING btree ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "platform_token_supply_requests_requested_by_idx" ON "platform_token_supply_requests" USING btree ("requested_by_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "warehouse_token_ledger_entry_type_idx" ON "warehouse_token_ledger" USING btree ("entry_type");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "warehouse_token_ledger_created_at_idx" ON "warehouse_token_ledger" USING btree ("created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "warehouse_token_ledger_supply_request_uidx" ON "warehouse_token_ledger" USING btree ("supply_request_id") WHERE "supply_request_id" is not null;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "platform_token_ledger_entry_type_idx" ON "platform_token_ledger" USING btree ("entry_type");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "platform_token_ledger_created_at_idx" ON "platform_token_ledger" USING btree ("created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "platform_token_ledger_supply_request_uidx" ON "platform_token_ledger" USING btree ("supply_request_id") WHERE "supply_request_id" is not null;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "platform_token_ledger_allocation_uidx" ON "platform_token_ledger" USING btree ("allocation_request_id") WHERE "allocation_request_id" is not null;
--> statement-breakpoint
INSERT INTO "warehouse_token_wallets" ("id", "available_tokens")
VALUES ('default', 0)
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "platform_token_wallets" ("id", "available_tokens")
VALUES ('notarioph', 0)
ON CONFLICT ("id") DO NOTHING;
