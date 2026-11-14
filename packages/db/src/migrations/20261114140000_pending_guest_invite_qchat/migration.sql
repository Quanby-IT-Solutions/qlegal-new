-- Pending QChat invite-link DMs for co-signers who do not have an account yet.
-- Flushed when they sign up or first authenticate. Additive and idempotent (expand step).

CREATE TABLE IF NOT EXISTS "pending_guest_invite_qchat_messages" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	"recipient_email" text NOT NULL,
	"sender_user_id" text NOT NULL,
	"appointment_id" text NOT NULL,
	"join_url" text NOT NULL,
	"content" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"intended_role" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"delivered_at" timestamp
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "pending_guest_invite_qchat_messages_dedupe_uidx"
	ON "pending_guest_invite_qchat_messages" USING btree ("dedupe_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pending_guest_invite_qchat_messages_email_pending_idx"
	ON "pending_guest_invite_qchat_messages" USING btree ("recipient_email")
	WHERE "delivered_at" IS NULL;
--> statement-breakpoint
DO $$
BEGIN
	ALTER TABLE "pending_guest_invite_qchat_messages"
		ADD CONSTRAINT "pending_guest_invite_qchat_messages_sender_user_id_users_id_fkey"
		FOREIGN KEY ("sender_user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$
BEGIN
	ALTER TABLE "pending_guest_invite_qchat_messages"
		ADD CONSTRAINT "pending_guest_invite_qchat_messages_appointment_id_appointments_id_fkey"
		FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
