-- Token cancel credits: residual PHP + allow repeat quote_apply ledger rows
ALTER TABLE "client_token_wallets"
	ADD COLUMN IF NOT EXISTS "residual_php" integer NOT NULL DEFAULT 0;

DROP INDEX IF EXISTS "client_token_ledger_appt_user_type_uidx";

CREATE UNIQUE INDEX IF NOT EXISTS "client_token_ledger_appt_user_type_uidx"
	ON "client_token_ledger" ("appointment_id", "user_id", "entry_type")
	WHERE "appointment_id" IS NOT NULL
		AND "entry_type" NOT IN ('quote_apply', 'quote_apply_reversal', 'cancel_credit');
