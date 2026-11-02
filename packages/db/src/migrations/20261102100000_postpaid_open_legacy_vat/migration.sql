-- Open postpaid statements were backfilled as net-only (vat_php = 0, amount = subtotal).
-- Recompute 12% VAT for unpaid open rows so invoices and amount due match current billing.
-- Paid / settled / void rows are left unchanged.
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
	AND "amount_php" = "subtotal_php"
	AND "usage_tokens" > 0;
