-- Keep Declined history when an ENP releases a claimed open-pool upload.
ALTER TABLE "document_review_enp_approvals"
	ADD COLUMN IF NOT EXISTS "enp_declined_at" timestamp,
	ADD COLUMN IF NOT EXISTS "enp_decline_reason" text;

CREATE INDEX IF NOT EXISTS "document_review_enp_approvals_enp_declined_at_idx"
	ON "document_review_enp_approvals" ("enp_declined_at");
