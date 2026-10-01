CREATE TABLE IF NOT EXISTS "global_profiles" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"normalized_email" text NOT NULL,
	"email" text NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"image" text,
	"email_verified" boolean DEFAULT true NOT NULL,
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "global_profiles_normalized_email_unique" UNIQUE("normalized_email")
);

CREATE TABLE IF NOT EXISTS "global_profile_accounts" (
	"global_profile_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"account_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "global_profile_accounts_provider_id_account_id_pk"
		PRIMARY KEY("provider_id","account_id")
);

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "global_profile_id" text;

INSERT INTO "global_profiles" (
	"normalized_email",
	"email",
	"name",
	"image",
	"email_verified",
	"created_at",
	"updated_at"
)
SELECT DISTINCT ON (lower(trim("email")))
	lower(trim("email")) AS "normalized_email",
	"email",
	coalesce(nullif(trim("name"), ''), '') AS "name",
	"image",
	bool_or("email_verified") OVER (PARTITION BY lower(trim("email"))) AS "email_verified",
	min("created_at") OVER (PARTITION BY lower(trim("email"))) AS "created_at",
	now() AS "updated_at"
FROM "users"
WHERE trim("email") <> ''
ORDER BY lower(trim("email")), "created_at" ASC
ON CONFLICT ("normalized_email") DO UPDATE SET
	"email" = EXCLUDED."email",
	"name" = CASE
		WHEN "global_profiles"."name" = '' THEN EXCLUDED."name"
		ELSE "global_profiles"."name"
	END,
	"image" = coalesce("global_profiles"."image", EXCLUDED."image"),
	"email_verified" = "global_profiles"."email_verified" OR EXCLUDED."email_verified",
	"updated_at" = now();

UPDATE "users" u
SET "global_profile_id" = gp."id",
	"updated_at" = now()
FROM "global_profiles" gp
WHERE u."global_profile_id" IS NULL
	AND lower(trim(u."email")) = gp."normalized_email";

INSERT INTO "global_profile_accounts" (
	"global_profile_id",
	"provider_id",
	"account_id",
	"created_at",
	"updated_at"
)
SELECT DISTINCT ON (a."provider_id", a."account_id")
	u."global_profile_id",
	a."provider_id",
	a."account_id",
	coalesce(a."created_at", now()),
	now()
FROM "accounts" a
INNER JOIN "users" u ON u."id" = a."user_id"
WHERE u."global_profile_id" IS NOT NULL
	AND a."provider_id" IS NOT NULL
	AND a."account_id" IS NOT NULL
ORDER BY a."provider_id", a."account_id", a."created_at" ASC
ON CONFLICT ("provider_id", "account_id") DO UPDATE SET
	"global_profile_id" = EXCLUDED."global_profile_id",
	"updated_at" = now();

CREATE INDEX IF NOT EXISTS "global_profiles_deleted_at_idx"
	ON "global_profiles" ("deleted_at");
CREATE INDEX IF NOT EXISTS "global_profiles_normalized_email_idx"
	ON "global_profiles" ("normalized_email");
CREATE INDEX IF NOT EXISTS "global_profile_accounts_profile_id_idx"
	ON "global_profile_accounts" ("global_profile_id");
CREATE INDEX IF NOT EXISTS "users_global_profile_id_idx"
	ON "users" ("global_profile_id");
CREATE UNIQUE INDEX IF NOT EXISTS "users_platform_global_profile_uidx"
	ON "users" ("platform_id", "global_profile_id")
	WHERE "global_profile_id" IS NOT NULL;

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint
		WHERE conname = 'global_profile_accounts_global_profile_id_global_profiles_id_fk'
			AND conrelid = 'public.global_profile_accounts'::regclass
	) THEN
		ALTER TABLE "global_profile_accounts"
			ADD CONSTRAINT "global_profile_accounts_global_profile_id_global_profiles_id_fk"
			FOREIGN KEY ("global_profile_id")
			REFERENCES "global_profiles"("id")
			ON DELETE CASCADE;
	END IF;

	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint
		WHERE conname = 'users_global_profile_id_global_profiles_id_fk'
			AND conrelid = 'public.users'::regclass
	) THEN
		ALTER TABLE "users"
			ADD CONSTRAINT "users_global_profile_id_global_profiles_id_fk"
			FOREIGN KEY ("global_profile_id")
			REFERENCES "global_profiles"("id")
			ON DELETE SET NULL;
	END IF;
END $$;
