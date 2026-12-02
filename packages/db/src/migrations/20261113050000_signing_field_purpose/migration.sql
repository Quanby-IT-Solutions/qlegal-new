ALTER TABLE "signing_document_fields"
	ADD COLUMN IF NOT EXISTS "purpose" text;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "signing_document_fields"
		ADD CONSTRAINT "signing_document_fields_purpose_chk"
		CHECK (
			"purpose" IS NULL
			OR "purpose" IN ('notary_certificate_signature')
		);
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "signing_document_fields_qs_purpose_uidx"
	ON "signing_document_fields" ("quicksign_project_id", "purpose")
	WHERE "purpose" IS NOT NULL AND "quicksign_project_id" IS NOT NULL;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "signing_document_fields_meeting_purpose_uidx"
	ON "signing_document_fields" ("appointment_id", "document_file_object_id", "purpose")
	WHERE "purpose" IS NOT NULL AND "appointment_id" IS NOT NULL AND "document_file_object_id" IS NOT NULL;
