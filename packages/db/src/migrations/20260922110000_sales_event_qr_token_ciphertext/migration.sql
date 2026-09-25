ALTER TABLE "sales_event_qr_codes"
	ADD COLUMN IF NOT EXISTS "token_ciphertext" text;
