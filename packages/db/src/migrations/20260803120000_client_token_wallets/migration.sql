CREATE TABLE IF NOT EXISTS "client_token_wallets" (
	"user_id" text PRIMARY KEY NOT NULL,
	"available_tokens" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
 ALTER TABLE "client_token_wallets" ADD CONSTRAINT "client_token_wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "client_token_ledger" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"amount_tokens" integer NOT NULL,
	"balance_after_tokens" integer NOT NULL,
	"entry_type" text NOT NULL,
	"payment_intent_id" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
 ALTER TABLE "client_token_ledger" ADD CONSTRAINT "client_token_ledger_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
 ALTER TABLE "client_token_ledger" ADD CONSTRAINT "client_token_ledger_payment_intent_id_payment_intents_id_fk" FOREIGN KEY ("payment_intent_id") REFERENCES "public"."payment_intents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

CREATE INDEX IF NOT EXISTS "client_token_ledger_user_id_idx" ON "client_token_ledger" USING btree ("user_id");
CREATE INDEX IF NOT EXISTS "client_token_ledger_entry_type_idx" ON "client_token_ledger" USING btree ("entry_type");
CREATE UNIQUE INDEX IF NOT EXISTS "client_token_ledger_payment_intent_uidx" ON "client_token_ledger" USING btree ("payment_intent_id");
