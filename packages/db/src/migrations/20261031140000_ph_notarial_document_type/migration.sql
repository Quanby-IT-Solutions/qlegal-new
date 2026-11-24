-- Philippine notarial categories chosen in the client Upload a Document modal.
--
-- `document_review_request_files.document_type` stays free text. Quoting still
-- reads that instrument name, and rows created before this list keep it.
-- `ph_document_type` (nullable enum) and `document_type_other` (nullable text)
-- are new. Existing rows leave both null, so nothing is rewritten or dropped.
-- Other requires a trimmed name of at most 120 characters. Listed categories
-- must not store a free-text name.

DO $$
BEGIN
	CREATE TYPE "ph_notarial_document_type" AS ENUM (
		'affidavit',
		'power_of_attorney',
		'deed',
		'contract_agreement',
		'mortgage_security',
		'waiver_release_quitclaim',
		'consent_authorization',
		'certification_sworn_declaration',
		'promissory_note',
		'notarial_will',
		'other'
	);
EXCEPTION
	WHEN duplicate_object THEN NULL;
END
$$;

ALTER TABLE "document_review_request_files"
	ADD COLUMN IF NOT EXISTS "ph_document_type" "ph_notarial_document_type",
	ADD COLUMN IF NOT EXISTS "document_type_other" text;

ALTER TABLE "document_review_request_files"
	DROP CONSTRAINT IF EXISTS "document_review_request_files_ph_document_type_other_chk";

ALTER TABLE "document_review_request_files"
	ADD CONSTRAINT "document_review_request_files_ph_document_type_other_chk"
	CHECK (
		(
			"ph_document_type" IS NULL
			AND "document_type_other" IS NULL
		)
		OR (
			"ph_document_type" = 'other'
			AND "document_type_other" IS NOT NULL
			AND "document_type_other" = btrim("document_type_other")
			AND char_length("document_type_other") BETWEEN 1 AND 120
		)
		OR (
			"ph_document_type" IS NOT NULL
			AND "ph_document_type" <> 'other'
			AND "document_type_other" IS NULL
		)
	);
