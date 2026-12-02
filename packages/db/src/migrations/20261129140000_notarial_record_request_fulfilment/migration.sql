-- RON-147: Inspection & Reproduction fulfilment. Attendance confirmation, the separate dated
-- ENB access entry the requester e-signs for an inspection (a row in enb_access_requests; the
-- original ENB entry is never modified), the outcome time, and the reproduction release.
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "attendance_confirmed_at" timestamp;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "inspection_entry_id" text;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "inspection_entry_signed_at" timestamp;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "outcome_recorded_at" timestamp;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "release_instructions" text;
ALTER TABLE "notarial_record_requests" ADD COLUMN IF NOT EXISTS "released_at" timestamp;
DO $$ BEGIN
	ALTER TABLE "notarial_record_requests" ADD CONSTRAINT "notarial_record_requests_inspection_entry_id_enb_access_requests_id_fk" FOREIGN KEY ("inspection_entry_id") REFERENCES "public"."enb_access_requests"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
