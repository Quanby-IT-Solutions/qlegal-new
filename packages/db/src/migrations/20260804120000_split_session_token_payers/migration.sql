DROP INDEX IF EXISTS "client_token_ledger_appointment_uidx";

CREATE UNIQUE INDEX IF NOT EXISTS "client_token_ledger_appt_user_type_uidx"
	ON "client_token_ledger" USING btree ("appointment_id", "user_id", "entry_type")
	WHERE "appointment_id" IS NOT NULL;
