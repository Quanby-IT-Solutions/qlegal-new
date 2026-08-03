CREATE TABLE IF NOT EXISTS "enp_wallets" (
	"user_id" text PRIMARY KEY NOT NULL,
	"available_balance_php" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_wallets" ADD CONSTRAINT "enp_wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "enp_wallet_ledger" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"amount_php" integer NOT NULL,
	"balance_after_php" integer NOT NULL,
	"entry_type" text NOT NULL,
	"appointment_id" text,
	"payment_intent_id" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_wallet_ledger" ADD CONSTRAINT "enp_wallet_ledger_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_wallet_ledger" ADD CONSTRAINT "enp_wallet_ledger_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_wallet_ledger" ADD CONSTRAINT "enp_wallet_ledger_payment_intent_id_payment_intents_id_fk" FOREIGN KEY ("payment_intent_id") REFERENCES "public"."payment_intents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enp_wallet_ledger_user_id_idx" ON "enp_wallet_ledger" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enp_wallet_ledger_entry_type_idx" ON "enp_wallet_ledger" USING btree ("entry_type");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enp_wallet_ledger_payment_intent_idx" ON "enp_wallet_ledger" USING btree ("payment_intent_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enp_wallet_ledger_appointment_idx" ON "enp_wallet_ledger" USING btree ("appointment_id");
