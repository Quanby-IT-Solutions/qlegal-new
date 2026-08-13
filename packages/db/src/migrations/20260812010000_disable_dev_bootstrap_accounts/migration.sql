-- ATH-1 / AUTH-01: disable committed bootstrap operator accounts in existing DBs.
-- After this migration, production must not re-create them (BootstrapModule is module-graph gated).
-- Runbook: after deploy, confirm these emails cannot sign in; rotate any env that used the old literals.

UPDATE "users"
SET
	"platform_role" = 'none',
	"deleted_at" = COALESCE("deleted_at", NOW()),
	"updated_at" = NOW()
WHERE "email" IN ('admin@qlegal.local', 'superadmin@qlegal.local');

DELETE FROM "sessions"
WHERE "user_id" IN (
	SELECT "id" FROM "users"
	WHERE "email" IN ('admin@qlegal.local', 'superadmin@qlegal.local')
);

UPDATE "accounts"
SET
	"password" = NULL,
	"updated_at" = NOW()
WHERE "user_id" IN (
	SELECT "id" FROM "users"
	WHERE "email" IN ('admin@qlegal.local', 'superadmin@qlegal.local')
);
