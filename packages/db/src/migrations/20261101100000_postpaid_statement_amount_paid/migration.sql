-- Track pesos already confirmed toward a postpaid statement (supports partial bank transfers).
--
-- DevOps must apply this migration. Do not db:push it onto a shared database.

ALTER TABLE "postpaid_statements"
	ADD COLUMN IF NOT EXISTS "amount_paid_php" integer NOT NULL DEFAULT 0;
