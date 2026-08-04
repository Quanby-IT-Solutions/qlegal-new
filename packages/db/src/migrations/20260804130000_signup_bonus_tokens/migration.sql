-- One signup bonus credit per user (idempotent grant).
CREATE UNIQUE INDEX IF NOT EXISTS "client_token_ledger_signup_bonus_uidx"
	ON "client_token_ledger" USING btree ("user_id")
	WHERE "entry_type" = 'signup_bonus';
