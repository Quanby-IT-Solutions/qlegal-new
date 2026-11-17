-- QUA-711: correcting a mistyped signer email keeps the quicksign_signers slot (so placed
-- fields and the routing order survive) and revokes the previous recipient instead.
--
-- access_generation is bumped on every reassignment, and invite_token_hash stores only a
-- hash of the current invite secret, bound to the recipient id, project, email and that
-- generation. An invite issued before a correction can therefore never verify again.
-- Additive, idempotent and forward-only; existing rows start at generation 1 with no token.
ALTER TABLE "quicksign_signers"
	ADD COLUMN IF NOT EXISTS "access_generation" integer NOT NULL DEFAULT 1;
--> statement-breakpoint

ALTER TABLE "quicksign_signers"
	ADD COLUMN IF NOT EXISTS "invite_token_hash" text;
--> statement-breakpoint

ALTER TABLE "quicksign_signers"
	ADD COLUMN IF NOT EXISTS "invite_token_issued_at" timestamp;
--> statement-breakpoint

-- The audit trail of a correction. signing_audit_events is append-only, so the new event
-- type has to be admitted by the check constraint before the first row can be written.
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
			'signer_email_corrected'
		));
END $$;
