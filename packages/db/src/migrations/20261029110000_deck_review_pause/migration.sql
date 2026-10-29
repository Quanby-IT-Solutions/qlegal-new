-- Freeze a decking turn while the ENP has an uploaded document open.
ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "deck_offer_paused_at" timestamp;

ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "deck_offer_pause_heartbeat_at" timestamp;

ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "deck_offer_paused_remaining_ms" integer;
