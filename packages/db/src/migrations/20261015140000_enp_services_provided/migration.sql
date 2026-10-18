-- Which services an ENP / lawyer offers: electronic notarization, online consultation, both.
--
-- The platform inferred it until now — a commission meant notarization, enterprise tier
-- meant consultations — so a commissioned notary who does not take consultations had no way
-- to say so, and nothing recorded the answer either way.
--
-- Starts empty for everyone: nothing reads it to decide who can be booked yet, so an unset
-- profile behaves exactly as it does today.
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "services_provided" jsonb NOT NULL DEFAULT '[]'::jsonb;
