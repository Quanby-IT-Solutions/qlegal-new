-- ENP-quoted fee for certified true copy requests
ALTER TABLE "enb_access_requests"
	ADD COLUMN IF NOT EXISTS "quoted_fee_php" integer;

ALTER TABLE "enb_access_requests"
	ADD COLUMN IF NOT EXISTS "quote_sent_at" timestamp;

CREATE UNIQUE INDEX IF NOT EXISTS "payment_intents_ctc_succeeded_request_uidx"
	ON "payment_intents" ("enb_access_request_id")
	WHERE "enb_access_request_id" IS NOT NULL
		AND "purpose" = 'ctc_request'
		AND "status" = 'succeeded';
