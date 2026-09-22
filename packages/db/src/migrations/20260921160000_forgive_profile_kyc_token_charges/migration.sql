-- Forgive Profile KYC Qredit charges (bootstrap + identity success) and grant missing signup bonus.
-- Idempotent: skips already-forgiven KYC rows (metadata.profileKycForgiven) and existing signup_bonus.

-- 1) Credit wallets for unrepaired Profile KYC debits (debt first, then available)
WITH kyc_open AS (
	SELECT
		l."user_id",
		l."workspace_sub_org_id",
		ABS(l."amount_tokens")::integer AS "tokens"
	FROM "client_token_ledger" l
	WHERE l."entry_type" = 'kyc'
		AND l."amount_tokens" < 0
		AND COALESCE(l."metadata"->>'profileKycForgiven', 'false') <> 'true'
		AND l."workspace_sub_org_id" IS NOT NULL
),
kyc_agg AS (
	SELECT
		"user_id",
		"workspace_sub_org_id",
		SUM("tokens")::integer AS "credit_tokens"
	FROM kyc_open
	GROUP BY "user_id", "workspace_sub_org_id"
	HAVING SUM("tokens") > 0
),
wallet_before AS (
	SELECT
		a."user_id",
		a."workspace_sub_org_id",
		a."credit_tokens",
		w."available_tokens" AS "available_before",
		w."token_debt" AS "debt_before"
	FROM kyc_agg a
	INNER JOIN "client_token_wallets" w
		ON w."user_id" = a."user_id"
		AND w."workspace_sub_org_id" = a."workspace_sub_org_id"
),
wallet_update AS (
	UPDATE "client_token_wallets" w
	SET
		"token_debt" = GREATEST(0, b."debt_before" - LEAST(b."debt_before", b."credit_tokens")),
		"available_tokens" = b."available_before"
			+ (b."credit_tokens" - LEAST(b."debt_before", b."credit_tokens")),
		"updated_at" = now()
	FROM wallet_before b
	WHERE w."user_id" = b."user_id"
		AND w."workspace_sub_org_id" = b."workspace_sub_org_id"
	RETURNING
		w."user_id",
		w."workspace_sub_org_id",
		w."available_tokens",
		w."token_debt",
		b."credit_tokens"
)
INSERT INTO "client_token_ledger" (
	"id",
	"user_id",
	"workspace_sub_org_id",
	"amount_tokens",
	"balance_after_tokens",
	"entry_type",
	"metadata",
	"created_at"
)
SELECT
	gen_random_uuid()::text,
	wu."user_id",
	wu."workspace_sub_org_id",
	wu."credit_tokens",
	wu."available_tokens",
	'wallet_migration',
	jsonb_build_object(
		'reason', 'profile_kyc_forgive',
		'creditTokens', wu."credit_tokens",
		'forgivenAt', now()
	),
	now()
FROM wallet_update wu;

-- 2) Mark KYC rows forgiven so re-runs are no-ops
UPDATE "client_token_ledger" l
SET
	"metadata" = COALESCE(l."metadata", '{}'::jsonb) || jsonb_build_object(
		'profileKycForgiven', true,
		'profileKycForgivenAt', now()
	)
WHERE l."entry_type" = 'kyc'
	AND l."amount_tokens" < 0
	AND COALESCE(l."metadata"->>'profileKycForgiven', 'false') <> 'true';

-- 3) Grant missing signup_bonus (3) on personal workspace wallets
WITH users_needing_bonus AS (
	SELECT u."id" AS "user_id"
	FROM "users" u
	WHERE u."deleted_at" IS NULL
		AND NOT EXISTS (
			SELECT 1
			FROM "client_token_ledger" l
			WHERE l."user_id" = u."id"
				AND l."entry_type" = 'signup_bonus'
		)
		AND (
			EXISTS (SELECT 1 FROM "enp_profiles" ep WHERE ep."user_id" = u."id")
			OR EXISTS (SELECT 1 FROM "client_profiles" cp WHERE cp."user_id" = u."id")
			OR EXISTS (SELECT 1 FROM "client_token_wallets" tw WHERE tw."user_id" = u."id")
		)
),
personal_ws AS (
	SELECT
		unb."user_id",
		COALESCE(
			(
				SELECT so."id"
				FROM "enp_profiles" ep
				INNER JOIN "sub_orgs" so ON so."id" = ep."sub_org_id"
				WHERE ep."user_id" = unb."user_id"
					AND so."kind" = 'personal'
					AND so."deleted_at" IS NULL
				LIMIT 1
			),
			(
				SELECT so."id"
				FROM "client_profiles" cp
				INNER JOIN "sub_orgs" so ON so."id" = cp."sub_org_id"
				WHERE cp."user_id" = unb."user_id"
					AND so."kind" = 'personal'
					AND so."deleted_at" IS NULL
				LIMIT 1
			),
			(
				SELECT so."id"
				FROM "sub_orgs" so
				WHERE so."owner_id" = unb."user_id"
					AND so."kind" = 'personal'
					AND so."deleted_at" IS NULL
				ORDER BY so."created_at" ASC
				LIMIT 1
			),
			(
				SELECT tw."workspace_sub_org_id"
				FROM "client_token_wallets" tw
				WHERE tw."user_id" = unb."user_id"
					AND tw."workspace_sub_org_id" IS NOT NULL
				ORDER BY tw."created_at" ASC
				LIMIT 1
			)
		) AS "workspace_sub_org_id"
	FROM users_needing_bonus unb
),
eligible AS (
	SELECT *
	FROM personal_ws
	WHERE "workspace_sub_org_id" IS NOT NULL
),
ensured_wallets AS (
	INSERT INTO "client_token_wallets" (
		"user_id",
		"workspace_sub_org_id",
		"available_tokens",
		"token_debt",
		"created_at",
		"updated_at"
	)
	SELECT
		e."user_id",
		e."workspace_sub_org_id",
		0,
		0,
		now(),
		now()
	FROM eligible e
	ON CONFLICT ("user_id", "workspace_sub_org_id") DO NOTHING
),
wallet_before AS (
	SELECT
		e."user_id",
		e."workspace_sub_org_id",
		w."available_tokens" AS "available_before",
		w."token_debt" AS "debt_before"
	FROM eligible e
	INNER JOIN "client_token_wallets" w
		ON w."user_id" = e."user_id"
		AND w."workspace_sub_org_id" = e."workspace_sub_org_id"
),
credited AS (
	UPDATE "client_token_wallets" w
	SET
		"token_debt" = GREATEST(0, b."debt_before" - LEAST(b."debt_before", 3)),
		"available_tokens" = b."available_before" + (3 - LEAST(b."debt_before", 3)),
		"updated_at" = now()
	FROM wallet_before b
	WHERE w."user_id" = b."user_id"
		AND w."workspace_sub_org_id" = b."workspace_sub_org_id"
		AND NOT EXISTS (
			SELECT 1
			FROM "client_token_ledger" l
			WHERE l."user_id" = b."user_id"
				AND l."entry_type" = 'signup_bonus'
		)
	RETURNING
		w."user_id",
		w."workspace_sub_org_id",
		w."available_tokens"
)
INSERT INTO "client_token_ledger" (
	"id",
	"user_id",
	"workspace_sub_org_id",
	"amount_tokens",
	"balance_after_tokens",
	"entry_type",
	"metadata",
	"created_at"
)
SELECT
	gen_random_uuid()::text,
	c."user_id",
	c."workspace_sub_org_id",
	3,
	c."available_tokens",
	'signup_bonus',
	jsonb_build_object(
		'reason', 'new_user_welcome',
		'tokens', 3,
		'source', 'profile_kyc_forgive_migration'
	),
	now()
FROM credited c
WHERE NOT EXISTS (
	SELECT 1
	FROM "client_token_ledger" l
	WHERE l."user_id" = c."user_id"
		AND l."entry_type" = 'signup_bonus'
);
