-- One database, two front doors: record the brand an account was first seen on, so work
-- that runs with no request attached (cron, webhooks, queued email) has something to brand
-- itself as. Nullable: existing accounts predate the stamp and fall back to the default.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "signup_brand" text;
--> statement-breakpoint
-- Give one-shot system messages an identity that is not their text. They were deduped by
-- exact content, so any edit to the words — a typo, or naming the brand the user actually
-- signed up under — would re-deliver the message to everyone who already had it.
ALTER TABLE "dm_messages" ADD COLUMN IF NOT EXISTS "dedupe_key" text;
--> statement-breakpoint
-- Backfill the welcome messages already sent, under either brand's wording, so nobody is
-- greeted twice the first time the new key is used.
UPDATE "dm_messages"
SET "dedupe_key" = 'welcome'
WHERE "dedupe_key" IS NULL
  AND "type" = 'notification'
  AND ("content" LIKE 'Welcome to Quanby Legal%'
       OR "content" LIKE 'Welcome to QLegal%'
       OR "content" LIKE 'Welcome to NotarioPH%');
--> statement-breakpoint
-- Deduplicate any historical double-welcome before the index is built: keep the oldest.
UPDATE "dm_messages" m
SET "dedupe_key" = NULL
WHERE m."dedupe_key" IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM "dm_messages" o
    WHERE o."conversation_id" = m."conversation_id"
      AND o."sender_user_id" = m."sender_user_id"
      AND o."dedupe_key" = m."dedupe_key"
      AND (o."created_at" < m."created_at" OR (o."created_at" = m."created_at" AND o."id" < m."id"))
  );
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "dm_messages_sender_dedupe_key_uidx"
  ON "dm_messages" ("conversation_id", "sender_user_id", "dedupe_key")
  WHERE "dedupe_key" IS NOT NULL;
