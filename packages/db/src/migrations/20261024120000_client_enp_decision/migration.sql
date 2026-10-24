-- Client must accept the ENP who approved their upload before a quote can be sent.
-- A denial is timed: that ENP may approve the same upload again after 30 minutes.
ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "client_accepted_enp_at" timestamp;

ALTER TABLE "document_review_enp_approvals"
	ADD COLUMN IF NOT EXISTS "client_denied_at" timestamp;
