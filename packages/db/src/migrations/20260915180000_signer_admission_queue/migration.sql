-- Enterprise optional queued 1:1 signer admission (firm suborgs only).

ALTER TABLE "enterprise_intake_workflows"
ADD COLUMN IF NOT EXISTS "signer_admission_mode" text NOT NULL DEFAULT 'shared_room';

ALTER TABLE "document_review_requests"
ADD COLUMN IF NOT EXISTS "signer_admission_mode" text NOT NULL DEFAULT 'shared_room';

ALTER TABLE "appointments"
ADD COLUMN IF NOT EXISTS "signer_admission_mode" text NOT NULL DEFAULT 'shared_room';

CREATE TABLE IF NOT EXISTS "session_signer_queue" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"appointment_id" text NOT NULL,
	"signer_user_id" text NOT NULL,
	"queue_number" integer NOT NULL,
	"status" text NOT NULL DEFAULT 'waiting',
	"joined_waiting_at" timestamp,
	"called_at" timestamp,
	"notarization_started_at" timestamp,
	"notarization_ended_at" timestamp,
	"version" integer NOT NULL DEFAULT 1,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'session_signer_queue_appointment_id_appointments_id_fk'
	) THEN
		ALTER TABLE "session_signer_queue"
		ADD CONSTRAINT "session_signer_queue_appointment_id_appointments_id_fk"
		FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE cascade ON UPDATE no action;
	END IF;
END $$;

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'session_signer_queue_signer_user_id_users_id_fk'
	) THEN
		ALTER TABLE "session_signer_queue"
		ADD CONSTRAINT "session_signer_queue_signer_user_id_users_id_fk"
		FOREIGN KEY ("signer_user_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action;
	END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "session_signer_queue_appt_signer_uidx"
ON "session_signer_queue" USING btree ("appointment_id", "signer_user_id");

CREATE INDEX IF NOT EXISTS "session_signer_queue_appt_status_idx"
ON "session_signer_queue" USING btree ("appointment_id", "status");

CREATE INDEX IF NOT EXISTS "session_signer_queue_appt_queue_number_idx"
ON "session_signer_queue" USING btree ("appointment_id", "queue_number");

-- At most one active notarization participant per appointment.
CREATE UNIQUE INDEX IF NOT EXISTS "session_signer_queue_one_active_uidx"
ON "session_signer_queue" ("appointment_id")
WHERE "status" = 'in_notarization';
