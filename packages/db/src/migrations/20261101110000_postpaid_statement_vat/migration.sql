-- Add VAT breakdown to postpaid statements. Historical rows were net-only, so
-- backfill subtotal_php = amount_php and vat_php = 0 (do not inflate open bills).
--
-- DevOps must apply this migration. Do not db:push it onto a shared database.

ALTER TABLE "postpaid_statements"
	ADD COLUMN IF NOT EXISTS "subtotal_php" integer NOT NULL DEFAULT 0;

ALTER TABLE "postpaid_statements"
	ADD COLUMN IF NOT EXISTS "vat_php" integer NOT NULL DEFAULT 0;

UPDATE "postpaid_statements"
SET
	"subtotal_php" = "amount_php",
	"vat_php" = 0
WHERE "subtotal_php" = 0 AND "vat_php" = 0 AND "amount_php" > 0;
