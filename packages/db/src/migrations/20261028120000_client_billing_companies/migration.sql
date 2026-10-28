-- Company-scoped billing: nullable client on accounts, unique company per ENP,
-- usage attribution on charges, quote company FK on appointments/reviews.
-- Accounts with company_name fold into one company row per ENP + normalized name.

ALTER TABLE "client_billing_accounts" ALTER COLUMN "client_user_id" DROP NOT NULL;
--> statement-breakpoint

ALTER TABLE "client_billing_charges" ADD COLUMN IF NOT EXISTS "used_by_client_user_id" text;
--> statement-breakpoint
ALTER TABLE "client_billing_charges" ADD COLUMN IF NOT EXISTS "used_by_client_name" text;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "client_billing_charges"
		ADD CONSTRAINT "client_billing_charges_used_by_client_user_id_users_id_fk"
		FOREIGN KEY ("used_by_client_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "client_billing_charges_used_by_client_idx"
	ON "client_billing_charges" ("used_by_client_user_id");
--> statement-breakpoint

DROP INDEX IF EXISTS "client_billing_accounts_enp_client_uidx";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_accounts_enp_client_uidx"
	ON "client_billing_accounts" ("enp_user_id", "client_user_id")
	WHERE "client_user_id" IS NOT NULL;
--> statement-breakpoint

ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "quote_billing_company_id" text;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "appointments"
		ADD CONSTRAINT "appointments_quote_billing_company_id_client_billing_accounts_id_fk"
		FOREIGN KEY ("quote_billing_company_id") REFERENCES "client_billing_accounts"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_billing_company_id" text;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "document_review_requests"
		ADD CONSTRAINT "document_review_requests_quote_billing_company_id_client_billing_accounts_id_fk"
		FOREIGN KEY ("quote_billing_company_id") REFERENCES "client_billing_accounts"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

-- Fold accounts that share the same ENP + normalized company name into one company account.
WITH ranked AS (
	SELECT
		id,
		enp_user_id,
		lower(trim(company_name)) AS company_key,
		ROW_NUMBER() OVER (
			PARTITION BY enp_user_id, lower(trim(company_name))
			ORDER BY
				CASE WHEN status = 'active' THEN 0 ELSE 1 END,
				updated_at DESC,
				created_at ASC
		) AS rn
	FROM client_billing_accounts
	WHERE company_name IS NOT NULL AND length(trim(company_name)) > 0
),
canonical AS (
	SELECT id AS canonical_id, enp_user_id, company_key
	FROM ranked
	WHERE rn = 1
),
dupes AS (
	SELECT r.id AS dupe_id, c.canonical_id
	FROM ranked r
	INNER JOIN canonical c
		ON c.enp_user_id = r.enp_user_id AND c.company_key = r.company_key
	WHERE r.rn > 1
)
UPDATE client_billing_charges AS charges
SET account_id = dupes.canonical_id
FROM dupes
WHERE charges.account_id = dupes.dupe_id;
--> statement-breakpoint

WITH ranked AS (
	SELECT
		id,
		enp_user_id,
		lower(trim(company_name)) AS company_key,
		ROW_NUMBER() OVER (
			PARTITION BY enp_user_id, lower(trim(company_name))
			ORDER BY
				CASE WHEN status = 'active' THEN 0 ELSE 1 END,
				updated_at DESC,
				created_at ASC
		) AS rn
	FROM client_billing_accounts
	WHERE company_name IS NOT NULL AND length(trim(company_name)) > 0
),
canonical AS (
	SELECT id AS canonical_id, enp_user_id, company_key
	FROM ranked
	WHERE rn = 1
),
dupes AS (
	SELECT r.id AS dupe_id, c.canonical_id
	FROM ranked r
	INNER JOIN canonical c
		ON c.enp_user_id = r.enp_user_id AND c.company_key = r.company_key
	WHERE r.rn > 1
)
UPDATE client_billing_statements AS stmts
SET account_id = dupes.canonical_id
FROM dupes
WHERE stmts.account_id = dupes.dupe_id
	AND NOT EXISTS (
		SELECT 1
		FROM client_billing_statements existing
		WHERE existing.account_id = dupes.canonical_id
			AND existing.period_start = stmts.period_start
	);
--> statement-breakpoint

WITH ranked AS (
	SELECT
		id,
		enp_user_id,
		lower(trim(company_name)) AS company_key,
		ROW_NUMBER() OVER (
			PARTITION BY enp_user_id, lower(trim(company_name))
			ORDER BY
				CASE WHEN status = 'active' THEN 0 ELSE 1 END,
				updated_at DESC,
				created_at ASC
		) AS rn
	FROM client_billing_accounts
	WHERE company_name IS NOT NULL AND length(trim(company_name)) > 0
),
canonical AS (
	SELECT id AS canonical_id, enp_user_id, company_key
	FROM ranked
	WHERE rn = 1
),
dupes AS (
	SELECT r.id AS dupe_id, c.canonical_id
	FROM ranked r
	INNER JOIN canonical c
		ON c.enp_user_id = r.enp_user_id AND c.company_key = r.company_key
	WHERE r.rn > 1
)
UPDATE client_billing_retainers AS retainers
SET
	account_id = dupes.canonical_id,
	status = CASE
		WHEN retainers.status = 'active'
			AND EXISTS (
				SELECT 1
				FROM client_billing_retainers active
				WHERE active.account_id = dupes.canonical_id
					AND active.status = 'active'
					AND active.id <> retainers.id
			)
		THEN 'ended'
		ELSE retainers.status
	END,
	ends_at = CASE
		WHEN retainers.status = 'active'
			AND EXISTS (
				SELECT 1
				FROM client_billing_retainers active
				WHERE active.account_id = dupes.canonical_id
					AND active.status = 'active'
					AND active.id <> retainers.id
			)
		THEN COALESCE(retainers.ends_at, now())
		ELSE retainers.ends_at
	END,
	updated_at = now()
FROM dupes
WHERE retainers.account_id = dupes.dupe_id;
--> statement-breakpoint

WITH ranked AS (
	SELECT
		id,
		enp_user_id,
		lower(trim(company_name)) AS company_key,
		ROW_NUMBER() OVER (
			PARTITION BY enp_user_id, lower(trim(company_name))
			ORDER BY
				CASE WHEN status = 'active' THEN 0 ELSE 1 END,
				updated_at DESC,
				created_at ASC
		) AS rn
	FROM client_billing_accounts
	WHERE company_name IS NOT NULL AND length(trim(company_name)) > 0
),
canonical AS (
	SELECT id AS canonical_id, enp_user_id, company_key
	FROM ranked
	WHERE rn = 1
),
dupes AS (
	SELECT r.id AS dupe_id, c.canonical_id
	FROM ranked r
	INNER JOIN canonical c
		ON c.enp_user_id = r.enp_user_id AND c.company_key = r.company_key
	WHERE r.rn > 1
)
UPDATE client_billing_accounts AS accounts
SET
	status = 'closed',
	company_name = NULL,
	updated_at = now()
FROM dupes
WHERE accounts.id = dupes.dupe_id;
--> statement-breakpoint

-- Canonical company-named accounts become company-scoped (no single client owner).
UPDATE client_billing_accounts
SET
	client_user_id = NULL,
	company_name = trim(company_name),
	updated_at = now()
WHERE company_name IS NOT NULL
	AND length(trim(company_name)) > 0
	AND status <> 'closed';
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_accounts_enp_company_uidx"
	ON "client_billing_accounts" ("enp_user_id", (lower(trim("company_name"))))
	WHERE "company_name" IS NOT NULL AND length(trim("company_name")) > 0;
