-- BEN-2 — push notification device tokens (FR-NOT-01, INT-08).
--
-- One row per (user, device). `retired_at` rather than a delete, so de-registration on
-- sign-out is idempotent: a token already retired is a success, not a 404.
CREATE TABLE "push_device_tokens" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"device_id" text NOT NULL,
	"platform" text NOT NULL,
	"token" text NOT NULL,
	"retired_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "push_device_tokens_user_id_users_id_fk"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade
);

-- The upsert key. Keying on the token instead would make every FCM rotation a new row,
-- and four rows is four copies of every notification.
CREATE UNIQUE INDEX "push_device_tokens_user_device_idx"
	ON "push_device_tokens" ("user_id", "device_id");

CREATE INDEX "push_device_tokens_user_idx" ON "push_device_tokens" ("user_id");
CREATE INDEX "push_device_tokens_retired_idx" ON "push_device_tokens" ("retired_at");
