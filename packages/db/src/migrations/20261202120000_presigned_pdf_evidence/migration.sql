-- Pre-signed PDF uploads (Dropbox Sign, DocuSign, Adobe Acrobat Sign, …): the untouched original
-- bytes kept beside the upload, their SHA-256, and the prior signatures read from the file.
-- One row per uploaded file object; removed with it.
CREATE TABLE IF NOT EXISTS "presigned_pdf_evidence" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"file_object_id" text NOT NULL REFERENCES "file_objects"("id") ON DELETE cascade,
	"sub_org_id" text NOT NULL REFERENCES "sub_orgs"("id") ON DELETE restrict,
	"original_s3_key" text NOT NULL,
	"original_sha256" text NOT NULL,
	"original_size_bytes" bigint NOT NULL,
	"signature_count" integer NOT NULL,
	"certified" boolean DEFAULT false NOT NULL,
	"docmdp_permission" integer,
	"provider" text,
	"signatures" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"detected_at" timestamp NOT NULL,
	CONSTRAINT "presigned_pdf_evidence_file_object_id_unique" UNIQUE("file_object_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "presigned_pdf_evidence_sub_org_id_idx" ON "presigned_pdf_evidence" ("sub_org_id");
