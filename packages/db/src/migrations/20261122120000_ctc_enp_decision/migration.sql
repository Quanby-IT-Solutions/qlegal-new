-- RON-125: Certified True Copy requests wait for the ENP's approve / deny decision after payment.
-- `status` is free text, so the new `awaiting_enp_approval` value needs no enum change.
ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "ctc_selected_slot" text,
	ADD COLUMN IF NOT EXISTS "ctc_decision" text,
	ADD COLUMN IF NOT EXISTS "ctc_decided_at" timestamp,
	ADD COLUMN IF NOT EXISTS "ctc_decided_by_user_id" text,
	ADD COLUMN IF NOT EXISTS "ctc_denial_reasons" jsonb,
	ADD COLUMN IF NOT EXISTS "ctc_denial_other_reason" text,
	ADD COLUMN IF NOT EXISTS "ctc_denial_explanation" text;
