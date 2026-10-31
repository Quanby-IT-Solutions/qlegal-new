-- Per-party signing_status on document review uploads.
--
-- Party records are the objects in
-- document_review_request_files.client_signing_details -> 'parties'
-- (there is no standalone parties table). Each object gains signingStatus:
-- 'pre_signed', 'to_sign', or null. Existing rows stay null.
--
-- DevOps must apply this migration. Do not db:push it onto a shared database.

UPDATE "document_review_request_files" AS files
SET "client_signing_details" = jsonb_set(
	files."client_signing_details",
	'{parties}',
	COALESCE(
		(
			SELECT jsonb_agg(
				CASE
					WHEN party.value ? 'signingStatus' THEN party.value
					ELSE party.value || jsonb_build_object('signingStatus', NULL)
				END
				ORDER BY party.ordinality
			)
			FROM jsonb_array_elements(files."client_signing_details"->'parties')
				WITH ORDINALITY AS party(value, ordinality)
		),
		'[]'::jsonb
	)
)
WHERE files."client_signing_details" IS NOT NULL
	AND jsonb_typeof(files."client_signing_details"->'parties') = 'array'
	AND EXISTS (
		SELECT 1
		FROM jsonb_array_elements(files."client_signing_details"->'parties') AS party
		WHERE NOT (party ? 'signingStatus')
	);
