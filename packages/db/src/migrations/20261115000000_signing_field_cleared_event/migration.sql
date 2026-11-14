ALTER TABLE "signing_audit_events"
	DROP CONSTRAINT IF EXISTS "signing_audit_events_event_chk";
--> statement-breakpoint

ALTER TABLE "signing_audit_events"
	ADD CONSTRAINT "signing_audit_events_event_chk"
	CHECK ("event" IN ('field_placed', 'field_signed', 'field_cleared', 'fields_batch_signed', 'assent_accepted', 'declined', 'completed', 'notarized', 'sealed'));
