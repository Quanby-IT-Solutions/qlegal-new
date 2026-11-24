ALTER TABLE "dm_messages"
ADD COLUMN IF NOT EXISTS "reply_to_message_id" text;

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1
		FROM pg_constraint
		WHERE conname = 'dm_messages_reply_to_message_id_dm_messages_id_fk'
	) THEN
		ALTER TABLE "dm_messages"
			ADD CONSTRAINT "dm_messages_reply_to_message_id_dm_messages_id_fk"
			FOREIGN KEY ("reply_to_message_id")
			REFERENCES "public"."dm_messages"("id")
			ON DELETE set null
			ON UPDATE no action;
	END IF;
END $$;

CREATE INDEX IF NOT EXISTS "dm_messages_reply_to_message_id_idx"
	ON "dm_messages" ("reply_to_message_id");
