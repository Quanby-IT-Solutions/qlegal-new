CREATE TABLE IF NOT EXISTS "firm_wallets" (
	"sub_org_id" text PRIMARY KEY NOT NULL,
	"available_credits" integer DEFAULT 0 NOT NULL,
	"credits_per_appointment" integer DEFAULT 1 NOT NULL,
	"covers_client_platform_fee" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
 ALTER TABLE "firm_wallets" ADD CONSTRAINT "firm_wallets_sub_org_id_sub_orgs_id_fk" FOREIGN KEY ("sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "firm_wallet_ledger" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"sub_org_id" text NOT NULL,
	"amount_credits" integer NOT NULL,
	"balance_after_credits" integer NOT NULL,
	"entry_type" text NOT NULL,
	"appointment_id" text,
	"actor_user_id" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
 ALTER TABLE "firm_wallet_ledger" ADD CONSTRAINT "firm_wallet_ledger_sub_org_id_sub_orgs_id_fk" FOREIGN KEY ("sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
 ALTER TABLE "firm_wallet_ledger" ADD CONSTRAINT "firm_wallet_ledger_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
 ALTER TABLE "firm_wallet_ledger" ADD CONSTRAINT "firm_wallet_ledger_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

CREATE INDEX IF NOT EXISTS "firm_wallet_ledger_sub_org_id_idx" ON "firm_wallet_ledger" USING btree ("sub_org_id");
CREATE INDEX IF NOT EXISTS "firm_wallet_ledger_entry_type_idx" ON "firm_wallet_ledger" USING btree ("entry_type");
CREATE INDEX IF NOT EXISTS "firm_wallet_ledger_appointment_idx" ON "firm_wallet_ledger" USING btree ("appointment_id");

-- One debit per completed appointment (idempotent end-session / IEN repair paths).
CREATE UNIQUE INDEX IF NOT EXISTS "firm_wallet_ledger_appointment_debit_uidx"
	ON "firm_wallet_ledger" ("appointment_id")
	WHERE "entry_type" = 'appointment_debit' AND "appointment_id" IS NOT NULL;
