-- Workspace-scoped online presence (replace global users.last_seen_at writes)

CREATE TABLE IF NOT EXISTS "user_workspace_presence" (
	"user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"workspace_sub_org_id" text NOT NULL REFERENCES "sub_orgs"("id") ON DELETE CASCADE,
	"last_seen_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL DEFAULT now(),
	CONSTRAINT "user_workspace_presence_pkey" PRIMARY KEY ("user_id", "workspace_sub_org_id")
);

CREATE INDEX IF NOT EXISTS "user_workspace_presence_last_seen_at_idx"
	ON "user_workspace_presence" ("last_seen_at");

CREATE INDEX IF NOT EXISTS "user_workspace_presence_workspace_sub_org_id_idx"
	ON "user_workspace_presence" ("workspace_sub_org_id");

-- Backfill from users.last_seen_at onto each user's personal workspace
INSERT INTO "user_workspace_presence" ("user_id", "workspace_sub_org_id", "last_seen_at", "updated_at")
SELECT
	u."id",
	COALESCE(ep_personal."sub_org_id", cp."sub_org_id"),
	u."last_seen_at",
	COALESCE(u."updated_at", now())
FROM "users" u
LEFT JOIN "enp_profiles" ep ON ep."user_id" = u."id"
LEFT JOIN "sub_orgs" ep_personal ON ep_personal."id" = ep."sub_org_id"
	AND ep_personal."kind" = 'personal'
	AND ep_personal."deleted_at" IS NULL
LEFT JOIN "client_profiles" cp ON cp."user_id" = u."id"
WHERE u."last_seen_at" IS NOT NULL
	AND COALESCE(ep_personal."sub_org_id", cp."sub_org_id") IS NOT NULL
ON CONFLICT ("user_id", "workspace_sub_org_id") DO NOTHING;
