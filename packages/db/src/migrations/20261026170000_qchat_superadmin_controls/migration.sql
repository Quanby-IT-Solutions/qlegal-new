ALTER TABLE "dm_conversations"
ADD COLUMN IF NOT EXISTS "super_admin_archived_at" timestamp;

ALTER TABLE "dm_messages"
ADD COLUMN IF NOT EXISTS "deleted_for_everyone_at" timestamp;

CREATE TABLE IF NOT EXISTS "dm_message_user_deletions" (
	"message_id" text NOT NULL,
	"user_id" text NOT NULL,
	"deleted_at" timestamp NOT NULL DEFAULT now(),
	CONSTRAINT "dm_message_user_deletions_message_id_user_id_pk" PRIMARY KEY("message_id", "user_id"),
	CONSTRAINT "dm_message_user_deletions_message_id_dm_messages_id_fk"
		FOREIGN KEY ("message_id") REFERENCES "dm_messages"("id") ON DELETE CASCADE,
	CONSTRAINT "dm_message_user_deletions_user_id_users_id_fk"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "dm_message_user_deletions_user_id_idx"
	ON "dm_message_user_deletions" ("user_id");
