-- The rest of the ENP's ULAS membership compliance record.
--
-- `ulas_compliance` already holds the number the notarial seal prints. These two carry what
-- a number cannot: a note (an exemption, or the period it covers) and the date compliance
-- was certified — the same shape the MCLE fields beside them already have.
--
-- Null everywhere to begin with: no ENP has been asked for them yet, and the seal does not
-- read them, so nothing printed changes.
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "ulas_note" text,
	ADD COLUMN IF NOT EXISTS "ulas_date" timestamp;
