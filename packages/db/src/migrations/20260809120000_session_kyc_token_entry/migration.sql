-- Include session_kyc in the appointment session-charge idempotency unique index.
DROP INDEX IF EXISTS "client_token_ledger_appt_user_type_uidx";

CREATE UNIQUE INDEX IF NOT EXISTS "client_token_ledger_appt_user_type_uidx"
	ON "client_token_ledger" USING btree ("appointment_id", "user_id", "entry_type")
	WHERE "appointment_id" IS NOT NULL
		AND "entry_type" IN (
			'session_fee',
			'session_liveness',
			'session_documents',
			'session_livekit',
			'session_kyc'
		);
