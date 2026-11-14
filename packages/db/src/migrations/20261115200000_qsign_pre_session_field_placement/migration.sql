-- Pre-session qsign field placement: the ENP's assigned secretary may place signer
-- fields, and the ENP confirms them before signing opens. Additive and idempotent.
ALTER TABLE "appointment_documents"
	ADD COLUMN IF NOT EXISTS "qsign_fields_secretary_edited_at" timestamp,
	ADD COLUMN IF NOT EXISTS "qsign_fields_secretary_edited_by" text,
	ADD COLUMN IF NOT EXISTS "qsign_fields_confirmed_at" timestamp,
	ADD COLUMN IF NOT EXISTS "qsign_fields_confirmed_by" text;
--> statement-breakpoint

ALTER TABLE "signing_audit_events"
	DROP CONSTRAINT IF EXISTS "signing_audit_events_event_chk";
--> statement-breakpoint

ALTER TABLE "signing_audit_events"
	ADD CONSTRAINT "signing_audit_events_event_chk"
	CHECK ("event" IN ('field_placed', 'field_signed', 'field_cleared', 'fields_batch_signed', 'assent_accepted', 'declined', 'completed', 'notarized', 'sealed', 'fields_confirmed'));
