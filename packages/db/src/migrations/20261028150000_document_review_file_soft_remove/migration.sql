-- Soft-remove a document from a review without deleting the stored file.
-- removed_by_user_id is text to match users.id.
ALTER TABLE "document_review_request_files"
	ADD COLUMN IF NOT EXISTS "removed_at" timestamp;

ALTER TABLE "document_review_request_files"
	ADD COLUMN IF NOT EXISTS "removed_by_user_id" text;

ALTER TABLE "document_review_request_files"
	ADD COLUMN IF NOT EXISTS "removed_reason" text;

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint
		WHERE conname = 'document_review_request_files_removed_by_user_id_users_id_fk'
	) THEN
		ALTER TABLE "document_review_request_files"
			ADD CONSTRAINT "document_review_request_files_removed_by_user_id_users_id_fk"
			FOREIGN KEY ("removed_by_user_id") REFERENCES "users"("id")
			ON DELETE set null ON UPDATE no action;
	END IF;
END $$;
