-- RON-125 (v2): the ENP decision is issued as the official Approval or Denial letter. The letter
-- is stored as an immutable snapshot (never rewritten); the release notice (RON-129) is its own
-- snapshot with Mode and Date of Release.
ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "ctc_approval_details" jsonb,
	ADD COLUMN IF NOT EXISTS "ctc_denial_requirements" jsonb,
	ADD COLUMN IF NOT EXISTS "ctc_letter" jsonb,
	ADD COLUMN IF NOT EXISTS "ctc_release_notice" jsonb,
	ADD COLUMN IF NOT EXISTS "ctc_released_at" timestamp;
