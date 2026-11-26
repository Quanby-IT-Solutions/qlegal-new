-- T-014: admin-sent client invites can be revoked; one pending invite per enterprise + email.
-- Dry run first (read-only) to see how many older duplicate pending invites would be revoked:
--   SELECT count(*) FROM (
--     SELECT row_number() OVER (PARTITION BY "sub_org_id", lower("email") ORDER BY "created_at" DESC, "id" DESC) AS rn
--     FROM "firm_client_invites" WHERE "accepted_at" IS NULL
--   ) d WHERE d.rn > 1;
ALTER TABLE "firm_client_invites" ADD COLUMN IF NOT EXISTS "invited_by_user_id" text;
--> statement-breakpoint
ALTER TABLE "firm_client_invites" ADD COLUMN IF NOT EXISTS "revoked_at" timestamp;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "firm_client_invites" ADD CONSTRAINT "firm_client_invites_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
-- DATA CHANGE (T-014 M2): keep the newest pending invite per (enterprise, email); older duplicate
-- pending invites are marked revoked (rows are kept, nothing is deleted) so the partial unique
-- index can be built. Each revoked row is logged to audit_events
-- (event_type 'firm_client_invite_dedupe_revoked', actor NULL = migration, payload has the kept
-- invite id) and the count is RAISEd as a NOTICE in the migrate output. Their old links stop
-- working; the kept (newest) invite still works. Find them afterwards with:
--   SELECT * FROM audit_events WHERE event_type = 'firm_client_invite_dedupe_revoked';
DO $$
DECLARE
	revoked_count integer;
BEGIN
	WITH dup AS (
		SELECT "id", "sub_org_id", "email",
			row_number() OVER (
				PARTITION BY "sub_org_id", lower("email") ORDER BY "created_at" DESC, "id" DESC
			) AS rn,
			first_value("id") OVER (
				PARTITION BY "sub_org_id", lower("email") ORDER BY "created_at" DESC, "id" DESC
			) AS kept_id
		FROM "firm_client_invites"
		WHERE "accepted_at" IS NULL AND "revoked_at" IS NULL
	), revoked AS (
		UPDATE "firm_client_invites" fci
		SET "revoked_at" = now(), "updated_at" = now()
		FROM dup
		WHERE fci."id" = dup."id" AND dup.rn > 1
		RETURNING fci."id", fci."sub_org_id", dup.kept_id
	)
	INSERT INTO "audit_events" ("actor_user_id", "sub_org_id", "event_type", "target_table", "target_id", "payload")
	SELECT NULL, r."sub_org_id", 'firm_client_invite_dedupe_revoked', 'firm_client_invites', r."id",
		jsonb_build_object('migration', '20261125140100_firm_client_invites_admin_revoke', 'keptInviteId', r.kept_id)
	FROM revoked r;
	GET DIAGNOSTICS revoked_count = ROW_COUNT;
	RAISE NOTICE 'T-014 M2: revoked % duplicate pending firm_client_invites (logged to audit_events)', revoked_count;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "firm_client_invites_pending_sub_org_email_uidx" ON "firm_client_invites" USING btree ("sub_org_id", lower("email")) WHERE "accepted_at" IS NULL AND "revoked_at" IS NULL;
