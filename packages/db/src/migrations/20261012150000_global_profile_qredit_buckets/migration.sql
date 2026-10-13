ALTER TABLE "global_profile_qredit_wallets"
	ADD COLUMN IF NOT EXISTS "bonus_tokens" integer DEFAULT 0 NOT NULL,
	ADD COLUMN IF NOT EXISTS "purchased_tokens" integer DEFAULT 0 NOT NULL;

ALTER TABLE "global_profiles"
	ADD COLUMN IF NOT EXISTS "billeroo_company_code" text,
	ADD COLUMN IF NOT EXISTS "billeroo_company_synced_at" timestamp;

CREATE UNIQUE INDEX IF NOT EXISTS "global_profiles_billeroo_company_code_uidx"
	ON "global_profiles" ("billeroo_company_code")
	WHERE "billeroo_company_code" IS NOT NULL;

WITH personal_wallets AS (
	SELECT
		u."global_profile_id",
		sum(coalesce(w."available_tokens", 0))::integer AS "available_tokens",
		sum(coalesce(w."token_debt", 0))::integer AS "token_debt",
		sum(coalesce(w."bonus_tokens", 0))::integer AS "bonus_tokens",
		sum(coalesce(w."purchased_tokens", 0))::integer AS "purchased_tokens",
		min(w."created_at") AS "created_at",
		max(w."updated_at") AS "updated_at"
	FROM "client_token_wallets" w
	INNER JOIN "users" u ON u."id" = w."user_id"
	INNER JOIN "sub_orgs" so ON so."id" = w."workspace_sub_org_id"
	WHERE u."global_profile_id" IS NOT NULL
		AND so."kind" = 'personal'
		AND so."deleted_at" IS NULL
	GROUP BY u."global_profile_id"
)
INSERT INTO "global_profile_qredit_wallets" (
	"global_profile_id",
	"available_tokens",
	"token_debt",
	"bonus_tokens",
	"purchased_tokens",
	"created_at",
	"updated_at"
)
SELECT
	"global_profile_id",
	"available_tokens",
	"token_debt",
	"bonus_tokens",
	"purchased_tokens",
	coalesce("created_at", now()),
	coalesce("updated_at", now())
FROM personal_wallets
ON CONFLICT ("global_profile_id") DO UPDATE SET
	"available_tokens" = greatest(
		"global_profile_qredit_wallets"."available_tokens",
		EXCLUDED."available_tokens"
	),
	"token_debt" = greatest(
		"global_profile_qredit_wallets"."token_debt",
		EXCLUDED."token_debt"
	),
	"bonus_tokens" = greatest(
		"global_profile_qredit_wallets"."bonus_tokens",
		EXCLUDED."bonus_tokens"
	),
	"purchased_tokens" = greatest(
		"global_profile_qredit_wallets"."purchased_tokens",
		EXCLUDED."purchased_tokens"
	),
	"updated_at" = greatest(
		"global_profile_qredit_wallets"."updated_at",
		EXCLUDED."updated_at"
	);

WITH personal_billeroo AS (
	SELECT
		u."global_profile_id",
		upper(trim(ep."billeroo_company_code")) AS "company_code",
		min(ep."billeroo_company_synced_at") AS "company_synced_at",
		min(ep."updated_at") AS "updated_at"
	FROM "enp_profiles" ep
	INNER JOIN "users" u ON u."id" = ep."user_id"
	WHERE u."global_profile_id" IS NOT NULL
		AND trim(coalesce(ep."billeroo_company_code", '')) <> ''
	GROUP BY u."global_profile_id", upper(trim(ep."billeroo_company_code"))
),
unambiguous_billeroo AS (
	SELECT
		"global_profile_id",
		min("company_code") AS "company_code",
		min("company_synced_at") AS "company_synced_at",
		max("updated_at") AS "updated_at"
	FROM personal_billeroo
	GROUP BY "global_profile_id"
	HAVING count(*) = 1
)
UPDATE "global_profiles" gp
SET
	"billeroo_company_code" = ub."company_code",
	"billeroo_company_synced_at" = ub."company_synced_at",
	"updated_at" = greatest(gp."updated_at", coalesce(ub."updated_at", now()))
FROM unambiguous_billeroo ub
WHERE gp."id" = ub."global_profile_id"
	AND gp."billeroo_company_code" IS NULL;
