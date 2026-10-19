-- Billeroo per-ENP merchant + invoice lookup for Qredit purchase generate webhook

ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "billeroo_company_code" text,
	ADD COLUMN IF NOT EXISTS "billeroo_company_synced_at" timestamp;

CREATE UNIQUE INDEX IF NOT EXISTS "enp_profiles_billeroo_company_code_uidx"
	ON "enp_profiles" ("billeroo_company_code")
	WHERE "billeroo_company_code" IS NOT NULL;

ALTER TABLE "payment_intents"
	ADD COLUMN IF NOT EXISTS "billeroo_invoice_reference" text;

CREATE UNIQUE INDEX IF NOT EXISTS "payment_intents_billeroo_invoice_reference_uidx"
	ON "payment_intents" ("billeroo_invoice_reference")
	WHERE "billeroo_invoice_reference" IS NOT NULL;
