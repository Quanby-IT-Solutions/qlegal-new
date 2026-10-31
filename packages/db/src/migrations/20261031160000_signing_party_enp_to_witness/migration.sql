-- Invited ENP parties are witnesses. Rewrite stored signing-party role enp
-- to witness inside document_review_request_files.client_signing_details.
-- Name, email, and every other party field stay on the same JSON object.
-- Role is jsonb text, not a Postgres enum, so this statement does not change a type.
-- Idempotent: a row is updated only while a party still has role enp.
-- Apply with `pnpm db:migrate` (drizzle-kit migrate). Do not use db:push.

UPDATE "document_review_request_files" AS files
SET "client_signing_details" = jsonb_set(
	files."client_signing_details",
	'{parties}',
	COALESCE(
		(
			SELECT jsonb_agg(
				CASE
					WHEN party.value->>'role' = 'enp'
					THEN jsonb_set(party.value, '{role}', '"witness"'::jsonb)
					ELSE party.value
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
		WHERE party->>'role' = 'enp'
	);
