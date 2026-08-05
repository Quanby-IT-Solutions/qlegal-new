ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "notarization_type" text;
--> statement-breakpoint
-- Preserve existing act values that were mistakenly stored in document_type.
UPDATE "appointment_documents"
SET "notarization_type" = lower(replace("document_type", '-', '_'))
WHERE lower(replace(coalesce("document_type", ''), '-', '_')) IN (
	'acknowledgment',
	'jurat',
	'oath_affirmation',
	'copy_certification',
	'signature_witnessing'
);
--> statement-breakpoint
-- Free document_type for instrument names going forward when it only held the act.
UPDATE "appointment_documents"
SET "document_type" = NULL
WHERE "notarization_type" IS NOT NULL
	AND lower(replace(coalesce("document_type", ''), '-', '_')) = "notarization_type";
