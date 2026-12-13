-- New QSign seals are passwordless: parties/ENP use signed-in session, others Tier 2 email OTP.
-- Legacy rows keep password_hash; DROP NOT NULL is expand-safe for blue/green.
ALTER TABLE "qsign_document_access" ALTER COLUMN "password_hash" DROP NOT NULL;
