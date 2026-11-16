-- Backfill `commission_certificate_status = 'approved'` for profiles still at 'none' that the admin
-- Users & Roles page already calls ENP. The ENP-vs-lawyer rule is that page's (Ken's decision):
-- apps/backend/src/modules/v1/admin/admin.service.ts `deriveAppRole` (~1148-1179) and the
-- `listUsers` role filter (~1396-1403): ENP = users.platform_role = 'none' AND
-- enp_profiles.commission_certificate_status = 'approved'. Roll, NPN, validity, SC status and
-- certificate_status play no part in it; a course-certified profile that is not approved is a lawyer.
--
-- NOTE: that rule requires 'approved', and this backfill only touches 'none', so the discriminator
-- below matches ZERO rows by construction. The file is kept as-is (backup and revert included)
-- until the techlead decides whether to drop it.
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
	-- nothing else in this file) if the rule changes. Admin Users & Roles "ENP" (see header),
	-- still restricted to rows at 'none'. The two status conditions together never match.
	SELECT p."user_id", p."commission_certificate_status", p."updated_at"
	FROM "enp_profiles" p
	INNER JOIN "users" u ON u."id" = p."user_id"
	WHERE coalesce(u."platform_role", 'none') = 'none'
	  AND p."commission_certificate_status" = 'approved'
	  AND p."commission_certificate_status" = 'none'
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
