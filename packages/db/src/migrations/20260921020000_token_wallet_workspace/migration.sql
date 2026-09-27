-- Isolate ENP/client Qredits by workspace (mirror client_wallets)

-- 1) Token wallets: add workspace column
ALTER TABLE "client_token_wallets"
	ADD COLUMN IF NOT EXISTS "workspace_sub_org_id" text
		REFERENCES "sub_orgs"("id") ON DELETE CASCADE;

-- Prefer ENP personal org, then client personal org
UPDATE "client_token_wallets" tw
SET "workspace_sub_org_id" = ep."sub_org_id"
FROM "enp_profiles" ep
INNER JOIN "sub_orgs" so ON so."id" = ep."sub_org_id"
WHERE ep."user_id" = tw."user_id"
	AND tw."workspace_sub_org_id" IS NULL
	AND so."kind" = 'personal'
	AND so."deleted_at" IS NULL;

UPDATE "client_token_wallets" tw
SET "workspace_sub_org_id" = cp."sub_org_id"
FROM "client_profiles" cp
INNER JOIN "sub_orgs" so ON so."id" = cp."sub_org_id"
WHERE cp."user_id" = tw."user_id"
	AND tw."workspace_sub_org_id" IS NULL
	AND so."deleted_at" IS NULL;

-- Create personal orgs for any remaining wallet owners without a personal sub-org
WITH wallet_users AS (
	SELECT DISTINCT tw."user_id"
	FROM "client_token_wallets" tw
	WHERE tw."workspace_sub_org_id" IS NULL
),
created AS (
	INSERT INTO "sub_orgs" ("id", "owner_id", "name", "kind", "created_at", "updated_at")
	SELECT
		gen_random_uuid()::text,
		wu."user_id",
		COALESCE(NULLIF(TRIM(u."name"), ''), 'Personal') || ' (Personal)',
		'personal',
		now(),
		now()
	FROM wallet_users wu
	INNER JOIN "users" u ON u."id" = wu."user_id"
	RETURNING "id", "owner_id"
),
upd_enp AS (
	UPDATE "enp_profiles" ep
	SET "sub_org_id" = c."id", "updated_at" = now()
	FROM created c
	WHERE ep."user_id" = c."owner_id"
		AND EXISTS (
			SELECT 1 FROM "sub_orgs" so
			WHERE so."id" = ep."sub_org_id" AND so."kind" = 'firm'
		)
	RETURNING ep."user_id"
),
upd_client AS (
	UPDATE "client_profiles" cp
	SET "sub_org_id" = c."id", "updated_at" = now()
	FROM created c
	WHERE cp."user_id" = c."owner_id"
		AND (cp."sub_org_id" IS NULL OR NOT EXISTS (
			SELECT 1 FROM "sub_orgs" so
			WHERE so."id" = cp."sub_org_id" AND so."deleted_at" IS NULL
		))
	RETURNING cp."user_id"
),
ins_client AS (
	INSERT INTO "client_profiles" (
		"user_id", "sub_org_id", "first_name", "middle_name", "last_name",
		"created_at", "updated_at"
	)
	SELECT
		c."owner_id",
		c."id",
		split_part(COALESCE(u."name", 'User'), ' ', 1),
		'',
		COALESCE(
			NULLIF(TRIM(substring(COALESCE(u."name", 'User') FROM ' +(.*)$')), ''),
			'.'
		),
		now(),
		now()
	FROM created c
	INNER JOIN "users" u ON u."id" = c."owner_id"
	WHERE NOT EXISTS (SELECT 1 FROM "client_profiles" cp WHERE cp."user_id" = c."owner_id")
	RETURNING "user_id"
)
UPDATE "client_token_wallets" tw
SET "workspace_sub_org_id" = c."id"
FROM created c
WHERE tw."user_id" = c."owner_id"
	AND tw."workspace_sub_org_id" IS NULL;

UPDATE "client_token_wallets" tw
SET "workspace_sub_org_id" = ep."sub_org_id"
FROM "enp_profiles" ep
INNER JOIN "sub_orgs" so ON so."id" = ep."sub_org_id"
WHERE ep."user_id" = tw."user_id"
	AND tw."workspace_sub_org_id" IS NULL
	AND so."kind" = 'personal'
	AND so."deleted_at" IS NULL;

UPDATE "client_token_wallets" tw
SET "workspace_sub_org_id" = cp."sub_org_id"
FROM "client_profiles" cp
WHERE cp."user_id" = tw."user_id"
	AND tw."workspace_sub_org_id" IS NULL
	AND cp."sub_org_id" IS NOT NULL;

DO $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM "client_token_wallets" WHERE "workspace_sub_org_id" IS NULL
	) THEN
		RAISE EXCEPTION 'client_token_wallets.workspace_sub_org_id backfill incomplete';
	END IF;

	-- Collapse duplicates created while the table had no composite PK
	-- (ensureWalletTx onConflictDoNothing is a no-op without a unique target).
	CREATE TEMP TABLE "client_token_wallets_merged" ON COMMIT DROP AS
	SELECT
		"user_id",
		"workspace_sub_org_id",
		SUM("available_tokens")::int AS "available_tokens",
		SUM("token_debt")::int AS "token_debt",
		MIN("created_at") AS "created_at",
		MAX("updated_at") AS "updated_at"
	FROM "client_token_wallets"
	GROUP BY "user_id", "workspace_sub_org_id";

	DELETE FROM "client_token_wallets";
	INSERT INTO "client_token_wallets" (
		"user_id", "workspace_sub_org_id", "available_tokens", "token_debt", "created_at", "updated_at"
	)
	SELECT
		"user_id", "workspace_sub_org_id", "available_tokens", "token_debt", "created_at", "updated_at"
	FROM "client_token_wallets_merged";

	ALTER TABLE "client_token_wallets" DROP CONSTRAINT IF EXISTS "client_token_wallets_pkey";
	ALTER TABLE "client_token_wallets" ALTER COLUMN "workspace_sub_org_id" SET NOT NULL;
	ALTER TABLE "client_token_wallets"
		ADD CONSTRAINT "client_token_wallets_pkey" PRIMARY KEY ("user_id", "workspace_sub_org_id");
END $$;

CREATE INDEX IF NOT EXISTS "client_token_wallets_workspace_sub_org_id_idx"
	ON "client_token_wallets" ("workspace_sub_org_id");

-- 2) Token ledger workspace column
ALTER TABLE "client_token_ledger"
	ADD COLUMN IF NOT EXISTS "workspace_sub_org_id" text
		REFERENCES "sub_orgs"("id") ON DELETE SET NULL;

UPDATE "client_token_ledger" l
SET "workspace_sub_org_id" = tw."workspace_sub_org_id"
FROM "client_token_wallets" tw
WHERE tw."user_id" = l."user_id"
	AND l."workspace_sub_org_id" IS NULL;

UPDATE "client_token_ledger" l
SET "workspace_sub_org_id" = cp."sub_org_id"
FROM "client_profiles" cp
WHERE cp."user_id" = l."user_id"
	AND l."workspace_sub_org_id" IS NULL
	AND cp."sub_org_id" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "client_token_ledger_workspace_sub_org_id_idx"
	ON "client_token_ledger" ("workspace_sub_org_id");
