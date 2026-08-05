CREATE TABLE IF NOT EXISTS "payment_refund_attempts" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"payment_intent_id" text NOT NULL,
	"refund_request_id" text,
	"kind" text NOT NULL,
	"amount_php" integer NOT NULL,
	"reason" text NOT NULL,
	"tlpe_transaction_id" text NOT NULL,
	"tlpe_status_code" text,
	"tlpe_status_description" text,
	"status" text NOT NULL,
	"actor_user_id" text,
	"trigger" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payment_refund_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"payment_intent_id" text NOT NULL,
	"appointment_id" text,
	"reason" text NOT NULL,
	"appointment_status_before_cancel" text,
	"requested_by_user_id" text NOT NULL,
	"status" text DEFAULT 'pending_approval' NOT NULL,
	"approved_by_user_id" text,
	"approved_at" timestamp,
	"rejected_by_user_id" text,
	"rejected_at" timestamp,
	"rejection_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "settlement_status" text DEFAULT 'not_applicable' NOT NULL;
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "settlement_due_at" timestamp;
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "settled_at" timestamp;
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "refunded_at" timestamp;
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "refund_reason" text;
--> statement-breakpoint
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "meeting_ends_at" timestamp;
--> statement-breakpoint
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "recording_egress_id" text;
--> statement-breakpoint
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "recording_started_at" timestamp;
--> statement-breakpoint
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "recording_file_object_id" text;
--> statement-breakpoint
ALTER TABLE "session_rooms" ADD COLUMN IF NOT EXISTS "recording_stopped_at" timestamp;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_intents_settlement_due_idx" ON "payment_intents" ("settlement_status","settlement_due_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_refund_attempts_intent_idx" ON "payment_refund_attempts" ("payment_intent_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_refund_attempts_status_idx" ON "payment_refund_attempts" ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_refund_attempts_request_idx" ON "payment_refund_attempts" ("refund_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_refund_requests_intent_idx" ON "payment_refund_requests" ("payment_intent_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_refund_requests_status_idx" ON "payment_refund_requests" ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_refund_requests_appointment_idx" ON "payment_refund_requests" ("appointment_id");
--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "payment_refund_attempts" ADD CONSTRAINT "payment_refund_attempts_Iay2U9ocKh1B_fkey" FOREIGN KEY ("payment_intent_id") REFERENCES "payment_intents"("id") ON DELETE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "payment_refund_attempts" ADD CONSTRAINT "payment_refund_attempts_toO9Ol5NQBcC_fkey" FOREIGN KEY ("refund_request_id") REFERENCES "payment_refund_requests"("id") ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "payment_refund_attempts" ADD CONSTRAINT "payment_refund_attempts_actor_user_id_users_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "payment_refund_requests" ADD CONSTRAINT "payment_refund_requests_N82V4EIdbLwZ_fkey" FOREIGN KEY ("payment_intent_id") REFERENCES "payment_intents"("id") ON DELETE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "payment_refund_requests" ADD CONSTRAINT "payment_refund_requests_appointment_id_appointments_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "payment_refund_requests" ADD CONSTRAINT "payment_refund_requests_requested_by_user_id_users_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "payment_refund_requests" ADD CONSTRAINT "payment_refund_requests_approved_by_user_id_users_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "payment_refund_requests" ADD CONSTRAINT "payment_refund_requests_rejected_by_user_id_users_id_fkey" FOREIGN KEY ("rejected_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  ALTER TABLE "session_rooms" ADD CONSTRAINT "session_rooms_recording_file_object_id_file_objects_id_fkey" FOREIGN KEY ("recording_file_object_id") REFERENCES "file_objects"("id") ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
