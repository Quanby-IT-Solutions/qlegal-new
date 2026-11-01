-- QUA-241 [BUG-026]: statements marked paid before amount_paid_php existed still
-- read 0 paid. Backfill them as fully paid. Data only, no schema change, and safe
-- to re-run: once a row is backfilled it no longer matches amount_paid_php = 0.
--
-- DevOps must apply this migration. Do not db:push it onto a shared database.

UPDATE "postpaid_statements"
SET "amount_paid_php" = "amount_php"
WHERE "status" = 'paid' AND "amount_paid_php" = 0;
