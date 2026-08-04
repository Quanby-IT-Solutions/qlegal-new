ALTER TABLE "client_token_wallets" ADD COLUMN IF NOT EXISTS "token_debt" integer DEFAULT 0 NOT NULL;

ALTER TABLE "client_token_ledger" ADD COLUMN IF NOT EXISTS "appointment_id" text;
ALTER TABLE "client_token_ledger" ADD COLUMN IF NOT EXISTS "hyperverge_transaction_id" text;

DO $$ BEGIN
 ALTER TABLE "client_token_ledger" ADD CONSTRAINT "client_token_ledger_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
 ALTER TABLE "client_token_ledger" ADD CONSTRAINT "client_token_ledger_hyperverge_transaction_id_hyperverge_transactions_id_fk" FOREIGN KEY ("hyperverge_transaction_id") REFERENCES "public"."hyperverge_transactions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "client_token_ledger_appointment_uidx" ON "client_token_ledger" USING btree ("appointment_id");
CREATE UNIQUE INDEX IF NOT EXISTS "client_token_ledger_hyperverge_txn_uidx" ON "client_token_ledger" USING btree ("hyperverge_transaction_id");
