-- Firm-admin postpaid: billing scope on statements + firm credit limit on inventory wallets.

ALTER TABLE "postpaid_statements"
	ADD COLUMN IF NOT EXISTS "billing_scope" text DEFAULT 'personal' NOT NULL;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "postpaid_statements_firm_period_idx"
	ON "postpaid_statements" ("workspace_sub_org_id", "period_start", "billing_scope");
--> statement-breakpoint

ALTER TABLE "sub_org_token_wallets"
	ADD COLUMN IF NOT EXISTS "postpaid_credit_limit_tokens" integer;
--> statement-breakpoint

ALTER TABLE "sub_org_token_wallets"
	ADD COLUMN IF NOT EXISTS "postpaid_limit_warned_at" timestamp;
--> statement-breakpoint

-- Mark existing statements whose workspace is a firm as firm-scoped when the payer is the firm owner.
UPDATE "postpaid_statements" ps
SET "billing_scope" = 'firm',
	"updated_at" = now()
FROM "sub_orgs" so
WHERE so.id = ps."workspace_sub_org_id"
	AND so.kind = 'firm'
	AND so.deleted_at IS NULL
	AND ps."user_id" = so."owner_id"
	AND ps."billing_scope" = 'personal';
--> statement-breakpoint

-- Roll open/pending per-ENP firm-workspace statements into one firm-owner statement per period.
-- 1) Create firm-owner statements (pending_issue) where missing for periods that still have ENP firm bills.
INSERT INTO "postpaid_statements" (
	"id",
	"user_id",
	"workspace_sub_org_id",
	"billing_scope",
	"period_start",
	"period_end",
	"usage_tokens",
	"subtotal_php",
	"vat_php",
	"amount_php",
	"amount_paid_php",
	"status",
	"created_at",
	"updated_at"
)
SELECT
	gen_random_uuid()::text,
	so."owner_id",
	ps."workspace_sub_org_id",
	'firm',
	ps."period_start",
	MAX(ps."period_end"),
	0,
	0,
	0,
	0,
	0,
	'pending_issue',
	now(),
	now()
FROM "postpaid_statements" ps
INNER JOIN "sub_orgs" so
	ON so.id = ps."workspace_sub_org_id"
	AND so.kind = 'firm'
	AND so.deleted_at IS NULL
WHERE ps."user_id" <> so."owner_id"
	AND ps."status" IN ('pending_issue', 'issued', 'overdue', 'paid')
	AND NOT EXISTS (
		SELECT 1
		FROM "postpaid_statements" existing
		WHERE existing."user_id" = so."owner_id"
			AND existing."workspace_sub_org_id" = ps."workspace_sub_org_id"
			AND existing."period_start" = ps."period_start"
	)
GROUP BY so."owner_id", ps."workspace_sub_org_id", ps."period_start";
--> statement-breakpoint

-- 2) Reattach ledger rows from ENP firm statements onto the firm-owner statement for that period.
UPDATE "client_token_ledger" ctl
SET "postpaid_statement_id" = firm_stmt.id
FROM "postpaid_statements" enp_stmt
INNER JOIN "sub_orgs" so
	ON so.id = enp_stmt."workspace_sub_org_id"
	AND so.kind = 'firm'
	AND so.deleted_at IS NULL
INNER JOIN "postpaid_statements" firm_stmt
	ON firm_stmt."user_id" = so."owner_id"
	AND firm_stmt."workspace_sub_org_id" = enp_stmt."workspace_sub_org_id"
	AND firm_stmt."period_start" = enp_stmt."period_start"
WHERE ctl."postpaid_statement_id" = enp_stmt.id
	AND enp_stmt."user_id" <> so."owner_id"
	AND enp_stmt."status" IN ('pending_issue', 'issued', 'overdue', 'paid');
--> statement-breakpoint

-- 3) Refresh firm statement totals from attached ledger, keep the most open status, sum paid pesos.
UPDATE "postpaid_statements" firm_stmt
SET
	"billing_scope" = 'firm',
	"usage_tokens" = coalesce(agg.tokens, 0),
	"subtotal_php" = coalesce(agg.tokens, 0) * 50,
	"vat_php" = round(coalesce(agg.tokens, 0) * 50 * 0.12),
	"amount_php" = coalesce(agg.tokens, 0) * 50 + round(coalesce(agg.tokens, 0) * 50 * 0.12),
	"amount_paid_php" = coalesce(paid.paid_php, firm_stmt."amount_paid_php", 0),
	"status" = coalesce(paid.best_status, firm_stmt."status"),
	"issued_at" = coalesce(firm_stmt."issued_at", paid.issued_at),
	"due_at" = coalesce(firm_stmt."due_at", paid.due_at),
	"paid_at" = coalesce(firm_stmt."paid_at", paid.paid_at),
	"updated_at" = now(),
	"metadata" = coalesce(firm_stmt."metadata", '{}'::jsonb) || jsonb_build_object(
		'migratedFromEnpFirmStatements', true
	)
FROM "sub_orgs" so
LEFT JOIN LATERAL (
	SELECT coalesce(sum(ctl."postpaid_tokens"), 0)::int AS tokens
	FROM "client_token_ledger" ctl
	WHERE ctl."postpaid_statement_id" = firm_stmt.id
) agg ON true
LEFT JOIN LATERAL (
	SELECT
		coalesce(sum(enp."amount_paid_php"), 0)::int AS paid_php,
		CASE
			WHEN bool_or(enp."status" = 'overdue') THEN 'overdue'
			WHEN bool_or(enp."status" = 'issued') THEN 'issued'
			WHEN bool_or(enp."status" = 'paid') THEN 'paid'
			WHEN bool_or(enp."status" = 'pending_issue') THEN 'pending_issue'
			ELSE firm_stmt."status"
		END AS best_status,
		min(enp."issued_at") AS issued_at,
		min(enp."due_at") AS due_at,
		min(enp."paid_at") AS paid_at
	FROM "postpaid_statements" enp
	WHERE enp."workspace_sub_org_id" = firm_stmt."workspace_sub_org_id"
		AND enp."period_start" = firm_stmt."period_start"
		AND enp."user_id" <> so."owner_id"
		AND enp."status" IN ('pending_issue', 'issued', 'overdue', 'paid')
) paid ON true
WHERE so.id = firm_stmt."workspace_sub_org_id"
	AND so.kind = 'firm'
	AND firm_stmt."user_id" = so."owner_id";
--> statement-breakpoint

-- 4) Void the old per-ENP firm-workspace statements that were rolled up.
UPDATE "postpaid_statements" enp_stmt
SET
	"status" = 'void',
	"updated_at" = now(),
	"metadata" = coalesce(enp_stmt."metadata", '{}'::jsonb) || jsonb_build_object(
		'voidReason', 'rolled_into_firm_statement',
		'voidedAt', now()
	)
FROM "sub_orgs" so
WHERE so.id = enp_stmt."workspace_sub_org_id"
	AND so.kind = 'firm'
	AND so.deleted_at IS NULL
	AND enp_stmt."user_id" <> so."owner_id"
	AND enp_stmt."status" IN ('pending_issue', 'issued', 'overdue', 'paid');
