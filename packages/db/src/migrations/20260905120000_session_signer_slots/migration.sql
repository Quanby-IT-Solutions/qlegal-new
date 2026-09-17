ALTER TABLE "appointments"
ADD COLUMN IF NOT EXISTS "session_signer_slots" jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "appointments"
ADD COLUMN IF NOT EXISTS "parent_appointment_id" text;

ALTER TABLE "appointment_documents"
ADD COLUMN IF NOT EXISTS "session_signer_slots" jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "document_review_requests"
ADD COLUMN IF NOT EXISTS "session_signer_slots" jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "document_review_request_files"
ADD COLUMN IF NOT EXISTS "session_signer_slots" jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "meeting_signature_requests"
ADD COLUMN IF NOT EXISTS "scheduled_at" timestamp;

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'appointments_parent_appointment_id_appointments_id_fk'
	) THEN
		ALTER TABLE "appointments"
		ADD CONSTRAINT "appointments_parent_appointment_id_appointments_id_fk"
		FOREIGN KEY ("parent_appointment_id") REFERENCES "appointments"("id") ON DELETE set null ON UPDATE no action;
	END IF;
END $$;

CREATE INDEX IF NOT EXISTS "appointments_parent_appointment_id_idx"
ON "appointments" USING btree ("parent_appointment_id");

-- Backfill slots from existing roles + scheduled_at / quote times.
UPDATE "appointments" a
SET "session_signer_slots" = COALESCE(
	(
		SELECT jsonb_agg(
			jsonb_build_object(
				'role', role_value,
				'scheduledAt', to_char(a.scheduled_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
			)
			ORDER BY ordinality
		)
		FROM jsonb_array_elements_text(COALESCE(a.session_signer_roles, '["enp","principal"]'::jsonb))
			WITH ORDINALITY AS roles(role_value, ordinality)
	),
	'[]'::jsonb
)
WHERE jsonb_array_length(COALESCE(a.session_signer_slots, '[]'::jsonb)) = 0
	AND jsonb_array_length(COALESCE(a.session_signer_roles, '[]'::jsonb)) > 0;

UPDATE "appointment_documents" d
SET "session_signer_slots" = COALESCE(
	(
		SELECT jsonb_agg(
			jsonb_build_object(
				'role', role_value,
				'scheduledAt', to_char(a.scheduled_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
			)
			ORDER BY ordinality
		)
		FROM "appointments" a,
			jsonb_array_elements_text(COALESCE(d.session_signer_roles, '["enp","principal"]'::jsonb))
				WITH ORDINALITY AS roles(role_value, ordinality)
		WHERE a.id = d.appointment_id
	),
	'[]'::jsonb
)
WHERE jsonb_array_length(COALESCE(d.session_signer_slots, '[]'::jsonb)) = 0
	AND jsonb_array_length(COALESCE(d.session_signer_roles, '[]'::jsonb)) > 0;

UPDATE "document_review_requests" r
SET "session_signer_slots" = COALESCE(
	(
		SELECT jsonb_agg(
			jsonb_build_object(
				'role', role_value,
				'scheduledAt', to_char(
					COALESCE(r.quote_scheduled_at, r.created_at) AT TIME ZONE 'UTC',
					'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
				)
			)
			ORDER BY ordinality
		)
		FROM jsonb_array_elements_text(COALESCE(r.session_signer_roles, '["enp","principal"]'::jsonb))
			WITH ORDINALITY AS roles(role_value, ordinality)
	),
	'[]'::jsonb
)
WHERE jsonb_array_length(COALESCE(r.session_signer_slots, '[]'::jsonb)) = 0
	AND jsonb_array_length(COALESCE(r.session_signer_roles, '[]'::jsonb)) > 0;

UPDATE "document_review_request_files" f
SET "session_signer_slots" = COALESCE(
	(
		SELECT jsonb_agg(
			jsonb_build_object(
				'role', role_value,
				'scheduledAt', to_char(
					COALESCE(r.quote_scheduled_at, r.created_at) AT TIME ZONE 'UTC',
					'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
				)
			)
			ORDER BY ordinality
		)
		FROM "document_review_requests" r,
			jsonb_array_elements_text(COALESCE(f.session_signer_roles, '["enp","principal"]'::jsonb))
				WITH ORDINALITY AS roles(role_value, ordinality)
		WHERE r.id = f.review_request_id
	),
	'[]'::jsonb
)
WHERE jsonb_array_length(COALESCE(f.session_signer_slots, '[]'::jsonb)) = 0
	AND jsonb_array_length(COALESCE(f.session_signer_roles, '[]'::jsonb)) > 0;
