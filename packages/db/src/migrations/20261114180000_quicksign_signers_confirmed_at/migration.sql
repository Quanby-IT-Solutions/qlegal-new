-- When the ENP explicitly saves the meeting signer list via Add Signers.
-- Sequences presigned/mixed REN docs: confirm signers first, then plot.
-- Additive and idempotent (expand step). Not applied here; Atlas applies.

ALTER TABLE "quicksign_projects"
	ADD COLUMN IF NOT EXISTS "signers_confirmed_at" timestamp;
