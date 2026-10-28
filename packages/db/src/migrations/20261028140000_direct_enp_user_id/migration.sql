-- ENP the client targeted when the upload was created (directory, firm, or invite).
-- Text matches users.id. Written once and never cleared, so a direct booking
-- can be cancelled instead of returned to the open pool.
ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "direct_enp_user_id" text;

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint
		WHERE conname = 'document_review_requests_direct_enp_user_id_users_id_fk'
	) THEN
		ALTER TABLE "document_review_requests"
			ADD CONSTRAINT "document_review_requests_direct_enp_user_id_users_id_fk"
			FOREIGN KEY ("direct_enp_user_id") REFERENCES "users"("id")
			ON DELETE set null ON UPDATE no action;
	END IF;
END $$;

CREATE INDEX IF NOT EXISTS "document_review_requests_direct_enp_user_id_idx"
	ON "document_review_requests" ("direct_enp_user_id");
