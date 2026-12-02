-- DocMDP permission on a certified upload is 1, 2 or 3 (PDF 32000-1, 12.8.2.2); NULL when the
-- file was not certified. Added in its own migration: 20261202120000_presigned_pdf_evidence is
-- already pushed and is not edited. Idempotent.
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint
		WHERE conname = 'presigned_pdf_evidence_docmdp_permission_chk'
	) THEN
		ALTER TABLE "presigned_pdf_evidence"
			ADD CONSTRAINT "presigned_pdf_evidence_docmdp_permission_chk"
			CHECK ("docmdp_permission" IS NULL OR "docmdp_permission" BETWEEN 1 AND 3);
	END IF;
END $$;
