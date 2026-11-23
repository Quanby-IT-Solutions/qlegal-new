-- RON-127 (v2): a Certified True Copy request starts from an existing ENB record and is routed
-- only to the ENP who notarized it. `ctc_stage` tracks the CTC lifecycle separately from the
-- review's generic `status`:
--   received > under_review > approved_awaiting_payment | denied > paid_ready > certified_released
ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "ctc_stage" text,
	ADD COLUMN IF NOT EXISTS "ctc_registry_act_id" text REFERENCES "registry_acts"("id") ON DELETE SET NULL,
	ADD COLUMN IF NOT EXISTS "ctc_reference_no" text,
	ADD COLUMN IF NOT EXISTS "ctc_supporting_files" jsonb;

CREATE INDEX IF NOT EXISTS "document_review_requests_ctc_registry_act_id_idx"
	ON "document_review_requests" ("ctc_registry_act_id");
CREATE UNIQUE INDEX IF NOT EXISTS "document_review_requests_ctc_reference_no_uidx"
	ON "document_review_requests" ("ctc_reference_no");
