-- Move remaining cancel-credit PHP value from client token ledger into peso client_wallets.
-- Prevents double-spend as Qredits after cancel credits are routed to PHP wallets.

INSERT INTO "client_wallets" ("user_id", "available_balance_php", "created_at", "updated_at")
SELECT
	agg."user_id",
	agg."credit_php",
	now(),
	now()
FROM (
	SELECT
		"user_id",
		SUM(GREATEST(COALESCE("remaining_value_php", 0), 0))::integer AS "credit_php"
	FROM "client_token_ledger"
	WHERE "entry_type" IN ('cancel_credit', 'cancel_credit_migration')
		AND COALESCE("remaining_value_php", 0) > 0
	GROUP BY "user_id"
) AS agg
WHERE agg."credit_php" > 0
ON CONFLICT ("user_id") DO UPDATE
SET
	"available_balance_php" = "client_wallets"."available_balance_php" + EXCLUDED."available_balance_php",
	"updated_at" = now();

INSERT INTO "client_wallet_ledger" (
	"id",
	"user_id",
	"amount_php",
	"balance_after_php",
	"remaining_php",
	"entry_type",
	"payment_intent_id",
	"appointment_id",
	"metadata",
	"created_at"
)
SELECT
	gen_random_uuid()::text,
	agg."user_id",
	agg."credit_php",
	COALESCE(w."available_balance_php", agg."credit_php"),
	agg."credit_php",
	'migration',
	NULL,
	NULL,
	jsonb_build_object(
		'source', 'token_cancel_credit_migration',
		'migratedAt', now()
	),
	now()
FROM (
	SELECT
		"user_id",
		SUM(GREATEST(COALESCE("remaining_value_php", 0), 0))::integer AS "credit_php"
	FROM "client_token_ledger"
	WHERE "entry_type" IN ('cancel_credit', 'cancel_credit_migration')
		AND COALESCE("remaining_value_php", 0) > 0
	GROUP BY "user_id"
) AS agg
LEFT JOIN "client_wallets" w ON w."user_id" = agg."user_id"
WHERE agg."credit_php" > 0;

UPDATE "client_token_ledger"
SET
	"remaining_value_php" = 0,
	"metadata" = COALESCE("metadata", '{}'::jsonb) || jsonb_build_object(
		'migratedRemainingToPesoWallet', true,
		'migratedAt', now()
	)
WHERE "entry_type" IN ('cancel_credit', 'cancel_credit_migration')
	AND COALESCE("remaining_value_php", 0) > 0;
