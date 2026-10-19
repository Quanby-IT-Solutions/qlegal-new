CREATE INDEX IF NOT EXISTS "client_token_ledger_billeroo_redeem_ref_idx"
	ON "client_token_ledger" (("metadata" ->> 'billerooRedeemReference'))
	WHERE "metadata" ->> 'billerooRedeemReference' IS NOT NULL;
