-- ENP-quoted fee for certified true copy requests
ALTER TABLE "enb_access_requests"
	ADD COLUMN IF NOT EXISTS "quoted_fee_php" integer;

ALTER TABLE "enb_access_requests"
	ADD COLUMN IF NOT EXISTS "quote_sent_at" timestamp;
