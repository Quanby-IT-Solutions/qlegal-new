-- RON-146: originating ENP review of Inspection / Reproduction requests. ENP-use-only block,
-- issued notices, requirements and principal responses, the 1 Qredit processing charge on
-- reproduction Accept, and the optional ENP processing fee with its payment.
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "enp_use_only" jsonb;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "notices" jsonb DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "requirements_note" text;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "principal_responses" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "qredit_charged_at" timestamp;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "fee_php" integer;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "fee_notes" text;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "fee_payment_instructions" text;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "fee_quoted_at" timestamp;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "payment_reference" text;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "payment_proof_file_object_id" text;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "payment_submitted_at" timestamp;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "paid_at" timestamp;
