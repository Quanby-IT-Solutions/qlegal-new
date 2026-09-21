-- Personal ↔ Firm workspace context: isolated wallets & bookings

-- 1) User last-chosen workspace
ALTER TABLE "users"
	ADD COLUMN IF NOT EXISTS "active_workspace" text NOT NULL DEFAULT 'personal';

-- 2) Session mirror of active workspace
ALTER TABLE "sessions"
	ADD COLUMN IF NOT EXISTS "active_workspace" text;

-- 3) ENP firm membership (mirror clients): keep personal sub_org_id, add firm_sub_org_id
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "firm_sub_org_id" text
		REFERENCES "sub_orgs"("id") ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS "enp_profiles_firm_sub_org_id_idx"
	ON "enp_profiles" ("firm_sub_org_id");

-- Migrate ENPs currently on a firm org: recreate personal org, move firm to firm_sub_org_id
WITH firm_enps AS (
	SELECT
		ep."user_id",
		ep."sub_org_id" AS firm_id,
		ep."first_name",
		ep."last_name",
		u."name" AS user_name
	FROM "enp_profiles" ep
	INNER JOIN "sub_orgs" so ON so."id" = ep."sub_org_id"
	INNER JOIN "users" u ON u."id" = ep."user_id"
	WHERE so."kind" = 'firm'
		AND so."deleted_at" IS NULL
		AND ep."firm_sub_org_id" IS NULL
),
created_personal AS (
	INSERT INTO "sub_orgs" (
		"id", "owner_id", "name", "kind", "created_at", "updated_at"
	)
	SELECT
		gen_random_uuid()::text,
		fe."user_id",
		COALESCE(NULLIF(TRIM(fe."user_name"), ''), 'Personal') || ' (Personal)',
		'personal',
		now(),
		now()
	FROM firm_enps fe
	RETURNING "id", "owner_id"
)
UPDATE "enp_profiles" ep
SET
	"firm_sub_org_id" = fe.firm_id,
	"sub_org_id" = cp."id",
	"updated_at" = now()
FROM firm_enps fe
INNER JOIN created_personal cp ON cp."owner_id" = fe."user_id"
WHERE ep."user_id" = fe."user_id";

-- Default active_workspace to firm when user has firm membership
UPDATE "users" u
SET "active_workspace" = 'firm', "updated_at" = now()
WHERE EXISTS (
	SELECT 1 FROM "client_profiles" cp
	WHERE cp."user_id" = u."id" AND cp."firm_sub_org_id" IS NOT NULL
)
OR EXISTS (
	SELECT 1 FROM "enp_profiles" ep
	WHERE ep."user_id" = u."id" AND ep."firm_sub_org_id" IS NOT NULL
);

-- 4) Client wallets: add workspace_sub_org_id, migrate PK
ALTER TABLE "client_wallets"
	ADD COLUMN IF NOT EXISTS "workspace_sub_org_id" text
		REFERENCES "sub_orgs"("id") ON DELETE CASCADE;

-- Ensure every wallet owner has a personal sub-org to attach historical balance
WITH wallet_users AS (
	SELECT DISTINCT cw."user_id"
	FROM "client_wallets" cw
	LEFT JOIN "client_profiles" cp ON cp."user_id" = cw."user_id"
	LEFT JOIN "sub_orgs" so ON so."id" = cp."sub_org_id" AND so."deleted_at" IS NULL
	WHERE cw."workspace_sub_org_id" IS NULL
		AND (cp."sub_org_id" IS NULL OR so."id" IS NULL)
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
upd_profiles AS (
	UPDATE "client_profiles" cp
	SET "sub_org_id" = c."id", "updated_at" = now()
	FROM created c
	WHERE cp."user_id" = c."owner_id"
	RETURNING cp."user_id"
),
ins_profiles AS (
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
SELECT 1;

UPDATE "client_wallets" cw
SET "workspace_sub_org_id" = cp."sub_org_id"
FROM "client_profiles" cp
WHERE cp."user_id" = cw."user_id"
	AND cw."workspace_sub_org_id" IS NULL
	AND cp."sub_org_id" IS NOT NULL;

-- Drop old PK and set composite PK (only if all rows have workspace)
DO $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM "client_wallets" WHERE "workspace_sub_org_id" IS NULL
	) THEN
		RAISE EXCEPTION 'client_wallets.workspace_sub_org_id backfill incomplete';
	END IF;

	ALTER TABLE "client_wallets" DROP CONSTRAINT IF EXISTS "client_wallets_pkey";
	ALTER TABLE "client_wallets" ALTER COLUMN "workspace_sub_org_id" SET NOT NULL;
	ALTER TABLE "client_wallets"
		ADD CONSTRAINT "client_wallets_pkey" PRIMARY KEY ("user_id", "workspace_sub_org_id");
END $$;

CREATE INDEX IF NOT EXISTS "client_wallets_workspace_sub_org_id_idx"
	ON "client_wallets" ("workspace_sub_org_id");

-- 5) Ledger workspace column
ALTER TABLE "client_wallet_ledger"
	ADD COLUMN IF NOT EXISTS "workspace_sub_org_id" text
		REFERENCES "sub_orgs"("id") ON DELETE SET NULL;

UPDATE "client_wallet_ledger" l
SET "workspace_sub_org_id" = cp."sub_org_id"
FROM "client_profiles" cp
WHERE cp."user_id" = l."user_id"
	AND l."workspace_sub_org_id" IS NULL
	AND cp."sub_org_id" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "client_wallet_ledger_workspace_sub_org_id_idx"
	ON "client_wallet_ledger" ("workspace_sub_org_id");

-- 6) Appointments + document reviews workspace stamp
ALTER TABLE "appointments"
	ADD COLUMN IF NOT EXISTS "workspace_sub_org_id" text
		REFERENCES "sub_orgs"("id") ON DELETE SET NULL;

ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "workspace_sub_org_id" text
		REFERENCES "sub_orgs"("id") ON DELETE SET NULL;

-- Backfill: firm client → firm workspace; else personal
UPDATE "appointments" a
SET "workspace_sub_org_id" = COALESCE(cp."firm_sub_org_id", cp."sub_org_id")
FROM "client_profiles" cp
WHERE cp."user_id" = a."client_user_id"
	AND a."workspace_sub_org_id" IS NULL;

UPDATE "document_review_requests" d
SET "workspace_sub_org_id" = COALESCE(cp."firm_sub_org_id", cp."sub_org_id")
FROM "client_profiles" cp
WHERE cp."user_id" = d."client_user_id"
	AND d."workspace_sub_org_id" IS NULL;

CREATE INDEX IF NOT EXISTS "appointments_workspace_sub_org_id_idx"
	ON "appointments" ("workspace_sub_org_id");
CREATE INDEX IF NOT EXISTS "document_review_requests_workspace_sub_org_id_idx"
	ON "document_review_requests" ("workspace_sub_org_id");
