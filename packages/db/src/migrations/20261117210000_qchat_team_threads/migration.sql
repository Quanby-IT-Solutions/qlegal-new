-- T-008 plan §6.1 / design §3.6 (M2): shared staff QChat ("QLegal Tech Team" threads).
-- Additive only (expand step): nullable columns or columns with defaults, a new table and indexes.
-- Every existing conversation stays `direct`, so behaviour is unchanged until M3 merges legacy
-- super_admin DMs into team threads (M3 is a separate script, dry run first, Ken's sign-off).
-- Idempotent. Not applied here; Atlas applies.

ALTER TABLE "dm_conversations"
	ADD COLUMN IF NOT EXISTS "kind" text NOT NULL DEFAULT 'direct',
	ADD COLUMN IF NOT EXISTS "customer_user_id" text REFERENCES "users"("id") ON DELETE CASCADE,
	ADD COLUMN IF NOT EXISTS "team_archived_at" timestamp,
	ADD COLUMN IF NOT EXISTS "team_archived_by_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
	ADD COLUMN IF NOT EXISTS "merged_into_conversation_id" text REFERENCES "dm_conversations"("id") ON DELETE SET NULL,
	ADD COLUMN IF NOT EXISTS "sensitive_flag" boolean NOT NULL DEFAULT false;

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'dm_conversations_kind_check'
	) THEN
		ALTER TABLE "dm_conversations"
			ADD CONSTRAINT "dm_conversations_kind_check" CHECK ("kind" IN ('direct', 'team'));
	END IF;
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'dm_conversations_team_customer_check'
	) THEN
		ALTER TABLE "dm_conversations"
			ADD CONSTRAINT "dm_conversations_team_customer_check"
			CHECK ("kind" <> 'team' OR "customer_user_id" IS NOT NULL);
	END IF;
END $$;

-- One team thread per customer.
CREATE UNIQUE INDEX IF NOT EXISTS "dm_conversations_team_customer_uidx"
	ON "dm_conversations" ("customer_user_id") WHERE "kind" = 'team';
CREATE INDEX IF NOT EXISTS "dm_conversations_merged_into_idx"
	ON "dm_conversations" ("merged_into_conversation_id") WHERE "merged_into_conversation_id" IS NOT NULL;

-- Per-staff read cursors for team threads (Q10). The customer keeps the pair cursor columns.
CREATE TABLE IF NOT EXISTS "dm_conversation_staff_reads" (
	"conversation_id" text NOT NULL REFERENCES "dm_conversations"("id") ON DELETE CASCADE,
	"staff_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"last_read_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL DEFAULT now(),
	PRIMARY KEY ("conversation_id", "staff_user_id")
);
CREATE INDEX IF NOT EXISTS "dm_conversation_staff_reads_staff_idx"
	ON "dm_conversation_staff_reads" ("staff_user_id");

-- Sender snapshots (staff viewers see who replied even after a rename or demotion), automation
-- marking, merge provenance and the stored client-facing attachment name (Rev 1 R5).
ALTER TABLE "dm_messages"
	ADD COLUMN IF NOT EXISTS "sender_kind" text NOT NULL DEFAULT 'human',
	ADD COLUMN IF NOT EXISTS "sender_email_snapshot" text,
	ADD COLUMN IF NOT EXISTS "sender_name_snapshot" text,
	ADD COLUMN IF NOT EXISTS "sender_role_snapshot" text,
	ADD COLUMN IF NOT EXISTS "origin_conversation_id" text REFERENCES "dm_conversations"("id") ON DELETE SET NULL,
	ADD COLUMN IF NOT EXISTS "customer_file_name" text;

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'dm_messages_sender_kind_check'
	) THEN
		ALTER TABLE "dm_messages"
			ADD CONSTRAINT "dm_messages_sender_kind_check" CHECK ("sender_kind" IN ('human', 'automation'));
	END IF;
END $$;

CREATE INDEX IF NOT EXISTS "dm_messages_origin_conversation_idx"
	ON "dm_messages" ("origin_conversation_id") WHERE "origin_conversation_id" IS NOT NULL;
