-- Legacy and admin-promoted ENPs: certified, with the credentials of a commissioned notary, but
-- the commission certificate was never marked approved. The notarization guard and the directory
-- now read `commission_certificate_status = 'approved'` as "this is an ENP", so record it.
-- Data-only and idempotent. Not applied here; Atlas applies.
--
-- Every row this changes is first copied into "enp_commission_backfill_20261116_backup" (its
-- previous status and updated_at), in the same statement, so the change can be undone.
-- A second run finds no candidates (they are 'approved' now) and changes nothing.
--
-- REVERT (run by hand; restores only rows still 'approved', so a later reject is left alone):
--
--   UPDATE "enp_profiles" e
--   SET "commission_certificate_status" = b."previous_commission_certificate_status",
--       "updated_at" = b."previous_updated_at"
--   FROM "enp_commission_backfill_20261116_backup" b
--   WHERE e."user_id" = b."user_id"
--     AND e."commission_certificate_status" = 'approved';
--
-- The backup table can be dropped once the backfill is confirmed.

CREATE TABLE IF NOT EXISTS "enp_commission_backfill_20261116_backup" (
	"user_id" text PRIMARY KEY,
	"previous_commission_certificate_status" text NOT NULL,
	"previous_updated_at" timestamp NOT NULL,
	"backed_up_at" timestamp NOT NULL DEFAULT now()
);

WITH "candidates" AS (
	-- THE DISCRIMINATOR: the only place that decides who is backfilled. Swap this WHERE (and
	-- nothing else in this file) if the rule changes.
	SELECT "user_id", "commission_certificate_status", "updated_at"
	FROM "enp_profiles"
	WHERE "certificate_status" = 'certified'
	  AND "commission_certificate_status" = 'none'
	  AND btrim(coalesce("roll_no", '')) <> ''
	  AND btrim(coalesce("npn_commission_no", '')) <> ''
	  AND "commission_valid_until" IS NOT NULL
	  AND "commission_valid_until" >= now()
	  AND lower(coalesce("sc_commission_status", '')) NOT IN (
	    'inactive', 'cancelled', 'canceled', 'revoked', 'disqualified', 'suspended', 'unknown'
	  )
),
"backup" AS (
	INSERT INTO "enp_commission_backfill_20261116_backup"
		("user_id", "previous_commission_certificate_status", "previous_updated_at")
	SELECT "user_id", "commission_certificate_status", "updated_at" FROM "candidates"
	ON CONFLICT ("user_id") DO NOTHING
)
UPDATE "enp_profiles" e
SET "commission_certificate_status" = 'approved',
    "updated_at" = now()
FROM "candidates" c
WHERE e."user_id" = c."user_id";
