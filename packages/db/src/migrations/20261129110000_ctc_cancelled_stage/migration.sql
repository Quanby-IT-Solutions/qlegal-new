-- RON-149: a Certified True Copy closed by cancel, quote decline, ENP close or expiry gets the
-- terminal stage "cancelled" (ctc_stage is text; no type change). Repair rows closed before this
-- release that still carry an open stage, so the principal can submit a new request.
UPDATE "document_review_requests"
SET
	"ctc_stage" = 'cancelled',
	"updated_at" = now()
WHERE "ctc_stage" IN ('received', 'under_review', 'approved_awaiting_payment')
	AND "status" IN ('cancelled', 'declined', 'rejected');
