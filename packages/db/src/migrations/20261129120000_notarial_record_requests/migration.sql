-- RON-144 / RON-145: Inspection (Template A) and Reproduction (Template B) requests about an
-- existing ENB entry. Started only by the record's principal from Notarized and routed only to the
-- originating ENP (registry_acts.enp_user_id). Never offered to the ENP pool.
CREATE TABLE IF NOT EXISTS "notarial_record_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'received' NOT NULL,
	"reference_no" text NOT NULL,
	"client_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE restrict,
	"enp_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE restrict,
	"registry_act_id" text NOT NULL REFERENCES "registry_acts"("id") ON DELETE restrict,
	"appointment_id" text REFERENCES "appointments"("id") ON DELETE set null,
	"document_file_id" text NOT NULL,
	"document_title" text NOT NULL,
	"letter" jsonb NOT NULL,
	"supporting_files" jsonb NOT NULL,
	"history" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "notarial_record_requests_reference_no_uidx" ON "notarial_record_requests" ("reference_no");
CREATE INDEX IF NOT EXISTS "notarial_record_requests_client_user_id_idx" ON "notarial_record_requests" ("client_user_id");
CREATE INDEX IF NOT EXISTS "notarial_record_requests_enp_user_id_idx" ON "notarial_record_requests" ("enp_user_id");
CREATE INDEX IF NOT EXISTS "notarial_record_requests_registry_act_id_idx" ON "notarial_record_requests" ("registry_act_id");
