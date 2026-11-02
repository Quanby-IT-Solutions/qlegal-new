-- SE-1: require View Details before starting an IEN session. The assigned ENP saving
-- eDST receipt details in View Details stamps details_reviewed_at on the upload (IEN
-- QuickSign) or the appointment (hybrid with an IEN leg); session start is refused with
-- 422 while stamped documents exist and the stamp is empty.
--
-- Backfill: rows whose eDST receipts are already complete were reviewed under the old
-- flow — stamp them so sessions that could start yesterday still start today.
-- A second run is a no-op.
--
-- DevOps must apply this migration. Do not db:push it onto a shared database.

ALTER TABLE "appointments"
    ADD COLUMN IF NOT EXISTS "details_reviewed_at" timestamp;

ALTER TABLE "document_review_requests"
    ADD COLUMN IF NOT EXISTS "details_reviewed_at" timestamp;

UPDATE "document_review_requests" r
SET "details_reviewed_at" = NOW()
WHERE r."details_reviewed_at" IS NULL
  AND EXISTS (
    SELECT 1 FROM "document_review_request_files" f
    WHERE f."review_request_id" = r."id"
      AND f."edst_count" > 0
      AND f."removed_at" IS NULL
  )
  AND NOT EXISTS (
    SELECT 1 FROM "document_review_request_files" f
    WHERE f."review_request_id" = r."id"
      AND f."edst_count" > 0
      AND f."removed_at" IS NULL
      AND (f."edst_transaction_no" IS NULL OR btrim(f."edst_transaction_no") = ''
        OR f."edst_paid_at" IS NULL
        OR f."edst_atc_code" IS NULL OR btrim(f."edst_atc_code") = '')
  );

UPDATE "appointments" a
SET "details_reviewed_at" = NOW()
WHERE a."details_reviewed_at" IS NULL
  AND EXISTS (
    SELECT 1 FROM "appointment_documents" d
    WHERE d."appointment_id" = a."id"
      AND d."edst_count" > 0
  )
  AND NOT EXISTS (
    SELECT 1 FROM "appointment_documents" d
    WHERE d."appointment_id" = a."id"
      AND d."edst_count" > 0
      AND (d."edst_transaction_no" IS NULL OR btrim(d."edst_transaction_no") = ''
        OR d."edst_paid_at" IS NULL
        OR d."edst_atc_code" IS NULL OR btrim(d."edst_atc_code") = '')
  );
