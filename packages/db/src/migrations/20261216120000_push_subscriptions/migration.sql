-- Web Push subscriptions for closed-tab QChat notifications. One row per browser/device
-- push endpoint; the backend sends a push to each recipient's rows when a QChat message is
-- created and deletes rows the push service reports as gone (404/410).
-- Additive only: new table + indexes.

CREATE TABLE IF NOT EXISTS "push_subscriptions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "push_subscriptions_user_id_users_id_fkey"
		FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"user_agent" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"last_used_at" timestamp
);

CREATE UNIQUE INDEX IF NOT EXISTS "push_subscriptions_endpoint_uidx"
	ON "push_subscriptions" ("endpoint");

CREATE INDEX IF NOT EXISTS "push_subscriptions_user_id_idx"
	ON "push_subscriptions" ("user_id");
