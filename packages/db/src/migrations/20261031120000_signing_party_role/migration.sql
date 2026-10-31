-- Added signing parties store role + full name + email on client_signing_details.
-- Older rows keep their split name parts. This backfill composes a display name
-- from those parts and marks a missing role as witness so both shapes stay readable.
-- It does not drop first_name-style keys; a later release can stop writing them.

UPDATE "document_review_request_files" AS files
SET "client_signing_details" = jsonb_set(
	files."client_signing_details",
	'{parties}',
	COALESCE(
		(
			SELECT jsonb_agg(
				CASE
					WHEN party.ordinality = 1 THEN party.value
					ELSE party.value || jsonb_build_object(
						'role', COALESCE(NULLIF(party.value->>'role', ''), 'witness'),
						'name', CASE
							WHEN length(trim(COALESCE(party.value->>'firstName', ''))) > 0
								AND length(trim(COALESCE(party.value->>'lastName', ''))) > 0
							THEN trim(concat_ws(
								' ',
								NULLIF(trim(party.value->>'firstName'), ''),
								NULLIF(trim(party.value->>'middleName'), ''),
								NULLIF(trim(party.value->>'lastName'), ''),
								NULLIF(trim(party.value->>'suffix'), '')
							))
							ELSE COALESCE(party.value->>'name', '')
						END
					)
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
	AND jsonb_typeof(files."client_signing_details"->'parties') = 'array';
