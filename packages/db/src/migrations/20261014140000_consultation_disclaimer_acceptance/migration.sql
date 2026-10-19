-- When each side accepted the consultation disclaimers.
--
-- The client accepts the Online Consultation Disclaimer to send the request; the lawyer
-- accepts the Professional Acknowledgment to send the quote. Both are already enforced in
-- the UI and refused by the API without them, but a blocked button proves nothing six
-- months later — these columns are the record.
--
-- Null for every existing row and for every notarization: neither disclaimer existed then,
-- and a notarization has no consultation to acknowledge.
ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "client_disclaimer_accepted_at" timestamp,
	ADD COLUMN IF NOT EXISTS "lawyer_acknowledgment_accepted_at" timestamp;
