-- Notarial Request (CTC first): a signed-in client asks for a Certified True Copy from the new
-- Notarial Request page (not Upload Document, not the RON-237 CTC on Notarized). The client picks
-- the ENP and types the ENB entry number; the chosen ENP agrees or disagrees; after an agreement
-- the client pays NotarioPH (1 Qredit + PHP 500); the super admin gives the final decision.
-- Additive only: one new table and its indexes. No existing table or row is changed.
CREATE TABLE IF NOT EXISTS "notarial_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"type" text DEFAULT 'ctc' NOT NULL,
	"status" text DEFAULT 'submitted' NOT NULL,
	"reference_no" text NOT NULL,
	"client_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE restrict,
	"enp_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE restrict,
	"entered_entry_no" text NOT NULL,
	"registry_act_id" text NOT NULL REFERENCES "registry_acts"("id") ON DELETE restrict,
	"letter" jsonb NOT NULL,
	"signature" jsonb NOT NULL,
	"signed_at" timestamp NOT NULL,
	"files" jsonb NOT NULL,
	"enb_snapshot" jsonb NOT NULL,
	"enp_decision" text,
	"enp_note" text,
	"enp_verification" jsonb,
	"enp_reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"enp_reason_other" text,
	"enp_decided_at" timestamp,
	"enp_signature" jsonb,
	"enp_signed_by_user_id" text REFERENCES "users"("id") ON DELETE set null,
	"enp_signed_at" timestamp,
	"fee_php" integer DEFAULT 550 NOT NULL,
	"fee_qredits" integer DEFAULT 1 NOT NULL,
	"payment_reference" text,
	"payment_proof_file_object_id" text,
	"payment_submitted_at" timestamp,
	"payment_rejected_note" text,
	"paid_at" timestamp,
	"payment_confirmed_by_user_id" text REFERENCES "users"("id") ON DELETE set null,
	"admin_decision" text,
	"admin_note" text,
	"admin_decided_by_user_id" text REFERENCES "users"("id") ON DELETE set null,
	"admin_decided_at" timestamp,
	"release" jsonb,
	"released_at" timestamp,
	"notices" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"history" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "notarial_requests_reference_no_uidx" ON "notarial_requests" ("reference_no");
CREATE INDEX IF NOT EXISTS "notarial_requests_client_user_id_idx" ON "notarial_requests" ("client_user_id");
CREATE INDEX IF NOT EXISTS "notarial_requests_enp_user_id_idx" ON "notarial_requests" ("enp_user_id");
CREATE INDEX IF NOT EXISTS "notarial_requests_status_idx" ON "notarial_requests" ("status");
CREATE INDEX IF NOT EXISTS "notarial_requests_registry_act_id_idx" ON "notarial_requests" ("registry_act_id");
