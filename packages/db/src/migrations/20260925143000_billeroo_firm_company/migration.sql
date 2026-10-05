-- Billeroo firm-scoped merchant for firm-workspace Qredit purchases

ALTER TABLE "sub_orgs"
	ADD COLUMN IF NOT EXISTS "billeroo_company_code" text,
	ADD COLUMN IF NOT EXISTS "billeroo_company_synced_at" timestamp;

CREATE UNIQUE INDEX IF NOT EXISTS "sub_orgs_billeroo_company_code_uidx"
	ON "sub_orgs" ("billeroo_company_code")
	WHERE "billeroo_company_code" IS NOT NULL;
