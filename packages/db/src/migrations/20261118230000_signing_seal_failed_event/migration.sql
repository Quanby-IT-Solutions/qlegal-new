-- QUA-724: a failed seal rolls the signing transaction back, then records that it
-- failed. The row is written on the pool after the rollback, so it has to be an
-- event the check constraint allows. The incident id in metadata matches the
-- id returned to the ENP. Additive and forward-only.
DO $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'signing_audit_events_event_chk'
	) THEN
		ALTER TABLE "signing_audit_events"
			DROP CONSTRAINT "signing_audit_events_event_chk";
	END IF;

	ALTER TABLE "signing_audit_events"
		ADD CONSTRAINT "signing_audit_events_event_chk"
		CHECK ("event" IN (
			'field_placed',
			'field_signed',
			'field_cleared',
			'fields_batch_signed',
			'assent_accepted',
			'declined',
			'completed',
			'notarized',
			'sealed',
			'fields_confirmed',
			'seal_failed',
			'signer_email_corrected'
		));
END $$;
