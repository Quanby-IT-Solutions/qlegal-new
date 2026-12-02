-- RON-150: pin a Certified True Copy to the server-made ENB copy. The certification seal refuses
-- a CTC whose review file is not this file (checked by id and sha256).
ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "ctc_source_file_object_id" text,
	ADD COLUMN IF NOT EXISTS "ctc_source_sha256" text;

-- Pin CTCs created before this migration to their current first review file, so they can still
-- be certified (new requests are pinned at creation).
UPDATE "document_review_requests" AS r
SET
	"ctc_source_file_object_id" = f."file_object_id",
	"ctc_source_sha256" = o."sha256"
FROM "document_review_request_files" AS f
JOIN "file_objects" AS o ON o."id" = f."file_object_id"
WHERE r."ctc_stage" IS NOT NULL
	AND r."ctc_source_file_object_id" IS NULL
	AND f."review_request_id" = r."id"
	AND f."sort_order" = 0;
