-- Direct client→ENP bookings no longer use the 30-minute quote-send deadline.
-- Clear in-flight timers so the countdown UI and expiry cron stop cancelling them.
UPDATE "document_review_requests"
SET "offers_open_until" = NULL,
	"updated_at" = NOW()
WHERE "direct_enp_user_id" IS NOT NULL
	AND "status" = 'pending'
	AND "quote_sent_at" IS NULL
	AND "offers_open_until" IS NOT NULL;
