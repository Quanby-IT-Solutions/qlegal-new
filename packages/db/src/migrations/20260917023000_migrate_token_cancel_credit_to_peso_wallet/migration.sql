-- Move remaining cancel-credit PHP value from client token ledger into peso client_wallets.
-- Prevents double-spend as Qredits after cancel credits are routed to PHP wallets.
--
-- client_wallets PK is (user_id, workspace_sub_org_id). Credits land on the client's
-- personal workspace from client_profiles.sub_org_id.

INSERT INTO "client_wallets" (
	"user_id",
	"workspace_sub_org_id",
	"available_balance_php",
	"created_at",
	"updated_at"
)
SELECT
	agg."user_id",
	cp."sub_org_id",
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
		AND COALESCE(("metadata" ->> 'migratedRemainingToPesoWallet')::boolean, false) IS NOT TRUE
	GROUP BY "user_id"
) AS agg
INNER JOIN "client_profiles" cp
	ON cp."user_id" = agg."user_id"
	AND cp."sub_org_id" IS NOT NULL
WHERE agg."credit_php" > 0
ON CONFLICT ("user_id", "workspace_sub_org_id") DO UPDATE
SET
	"available_balance_php" = "client_wallets"."available_balance_php" + EXCLUDED."available_balance_php",
	"updated_at" = now();
--> statement-breakpoint

INSERT INTO "client_wallet_ledger" (
	"id",
	"user_id",
	"workspace_sub_org_id",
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
	cp."sub_org_id",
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
		AND COALESCE(("metadata" ->> 'migratedRemainingToPesoWallet')::boolean, false) IS NOT TRUE
	GROUP BY "user_id"
) AS agg
INNER JOIN "client_profiles" cp
	ON cp."user_id" = agg."user_id"
	AND cp."sub_org_id" IS NOT NULL
LEFT JOIN "client_wallets" w
	ON w."user_id" = agg."user_id"
	AND w."workspace_sub_org_id" = cp."sub_org_id"
WHERE agg."credit_php" > 0;
--> statement-breakpoint

UPDATE "client_token_ledger"
SET
	"remaining_value_php" = 0,
	"metadata" = COALESCE("metadata", '{}'::jsonb) || jsonb_build_object(
		'migratedRemainingToPesoWallet', true,
		'migratedAt', now()
	)
WHERE "entry_type" IN ('cancel_credit', 'cancel_credit_migration')
	AND COALESCE("remaining_value_php", 0) > 0
	AND COALESCE(("metadata" ->> 'migratedRemainingToPesoWallet')::boolean, false) IS NOT TRUE
	AND EXISTS (
		SELECT 1
		FROM "client_profiles" cp
		WHERE cp."user_id" = "client_token_ledger"."user_id"
			AND cp."sub_org_id" IS NOT NULL
	);
