-- Drop document-review decking. Open uploads are visible to every eligible
-- certified ENP again, and any of them may approve without a per-ENP timer.
-- claim_token stays: share links still open the claim-and-quote flow.
DROP TABLE IF EXISTS "document_review_deck_turns";
--> statement-breakpoint
DROP INDEX IF EXISTS "document_review_requests_deck_offer_expires_at_idx";
--> statement-breakpoint
ALTER TABLE "document_review_requests" DROP CONSTRAINT IF EXISTS "document_review_requests_deck_offered_enp_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "document_review_requests" DROP COLUMN IF EXISTS "deck_offered_enp_user_id";
--> statement-breakpoint
ALTER TABLE "document_review_requests" DROP COLUMN IF EXISTS "deck_offer_expires_at";
--> statement-breakpoint
ALTER TABLE "document_review_requests" DROP COLUMN IF EXISTS "deck_exhausted_at";
--> statement-breakpoint
ALTER TABLE "document_review_requests" DROP COLUMN IF EXISTS "deck_offer_paused_at";
--> statement-breakpoint
ALTER TABLE "document_review_requests" DROP COLUMN IF EXISTS "deck_offer_pause_heartbeat_at";
--> statement-breakpoint
ALTER TABLE "document_review_requests" DROP COLUMN IF EXISTS "deck_offer_paused_remaining_ms";
