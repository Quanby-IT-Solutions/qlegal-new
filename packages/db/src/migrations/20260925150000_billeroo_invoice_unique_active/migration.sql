-- Allow Billeroo invoice refs on cancelled/failed intents so a reused test invoice
-- (or a retry after cancel) does not trip the unique index after a successful purchase-request.

DROP INDEX IF EXISTS "payment_intents_billeroo_invoice_reference_uidx";

CREATE UNIQUE INDEX IF NOT EXISTS "payment_intents_billeroo_invoice_reference_uidx"
	ON "payment_intents" ("billeroo_invoice_reference")
	WHERE "billeroo_invoice_reference" IS NOT NULL
		AND "status" IN ('pending', 'processing', 'succeeded');
