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
-- Keep the newest pending invite per (enterprise, email); older duplicates are marked revoked
-- (rows are kept, nothing is deleted) so the partial unique index can be built.
UPDATE "firm_client_invites" fci
SET "revoked_at" = now(), "updated_at" = now()
FROM (
	SELECT "id", row_number() OVER (
		PARTITION BY "sub_org_id", lower("email") ORDER BY "created_at" DESC, "id" DESC
	) AS rn
	FROM "firm_client_invites"
	WHERE "accepted_at" IS NULL AND "revoked_at" IS NULL
) dup
WHERE fci."id" = dup."id" AND dup.rn > 1;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "firm_client_invites_pending_sub_org_email_uidx" ON "firm_client_invites" USING btree ("sub_org_id", lower("email")) WHERE "accepted_at" IS NULL AND "revoked_at" IS NULL;
