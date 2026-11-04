-- Open postpaid statements may still have vat_php = 0 when the VAT columns were
-- never backfilled (subtotal_php left at 0 while amount_php holds the net total),
-- or when the earlier net-only repair required amount_php = subtotal_php.
-- Recompute 12% VAT for all unpaid open rows with usage. Paid / settled / void
-- rows are left unchanged.
--
-- DevOps must apply this migration. Do not db:push it onto a shared database.

UPDATE "postpaid_statements"
SET
	"subtotal_php" = "usage_tokens" * 50,
	"vat_php" = ROUND(("usage_tokens" * 50) * 1200 / 10000.0)::integer,
	"amount_php" = ("usage_tokens" * 50) + ROUND(("usage_tokens" * 50) * 1200 / 10000.0)::integer,
	"updated_at" = NOW()
WHERE "status" IN ('pending_issue', 'issued', 'overdue')
	AND "vat_php" = 0
	AND "usage_tokens" > 0;
