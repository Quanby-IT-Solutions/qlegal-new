-- Firm-shared billing companies: nullable enp_user_id, unique company per firm workspace.

ALTER TABLE "client_billing_accounts" ALTER COLUMN "enp_user_id" DROP NOT NULL;
--> statement-breakpoint

DROP INDEX IF EXISTS "client_billing_accounts_enp_client_uidx";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_accounts_enp_client_uidx"
	ON "client_billing_accounts" ("enp_user_id", "client_user_id")
	WHERE "client_user_id" IS NOT NULL AND "enp_user_id" IS NOT NULL;
--> statement-breakpoint

DROP INDEX IF EXISTS "client_billing_accounts_enp_company_uidx";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_accounts_enp_company_uidx"
	ON "client_billing_accounts" ("enp_user_id", (lower(trim("company_name"))))
	WHERE "enp_user_id" IS NOT NULL
		AND "company_name" IS NOT NULL
		AND length(trim("company_name")) > 0;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "client_billing_accounts_firm_company_uidx"
	ON "client_billing_accounts" ("workspace_sub_org_id", (lower(trim("company_name"))))
	WHERE "enp_user_id" IS NULL
		AND "workspace_sub_org_id" IS NOT NULL
		AND "company_name" IS NOT NULL
		AND length(trim("company_name")) > 0;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "client_billing_accounts_workspace_idx"
	ON "client_billing_accounts" ("workspace_sub_org_id");
