-- Failed QR / directed client uploads (schedule conflict, etc.) so the ENP can follow up.
CREATE TABLE IF NOT EXISTS "enp_failed_upload_attempts" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"enp_user_id" text NOT NULL,
	"client_user_id" text,
	"client_name" text,
	"client_email" text,
	"title" text,
	"proposed_slots" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"failure_code" text NOT NULL,
	"failure_message" text NOT NULL,
	"via_qr_invite" boolean DEFAULT false NOT NULL,
	"session_mode" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_failed_upload_attempts" ADD CONSTRAINT "enp_failed_upload_attempts_enp_user_id_users_id_fkey" FOREIGN KEY ("enp_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_failed_upload_attempts" ADD CONSTRAINT "enp_failed_upload_attempts_client_user_id_users_id_fkey" FOREIGN KEY ("client_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enp_failed_upload_attempts_enp_user_id_idx" ON "enp_failed_upload_attempts" ("enp_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enp_failed_upload_attempts_created_at_idx" ON "enp_failed_upload_attempts" ("created_at");
