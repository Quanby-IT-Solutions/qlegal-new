-- Consultation requests carry the fields of law the client says their concern falls under.
--
-- The client picks from ten grouped choices and may type two of their own, so this holds
-- free-form strings exactly like `enp_profiles.legal_specializations` — the same vocabulary
-- on both sides of the match, which is what lets a lawyer reading the open pool tell at a
-- glance whether a request is theirs to take.
--
-- Defaults to an empty array: every existing row, and every notarization, has none.
ALTER TABLE "document_review_requests"
	ADD COLUMN IF NOT EXISTS "legal_specializations" jsonb NOT NULL DEFAULT '[]'::jsonb;
