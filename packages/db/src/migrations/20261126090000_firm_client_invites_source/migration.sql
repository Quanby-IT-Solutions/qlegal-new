-- T-014 review MED1: remember where a pending client invite came from.
--   'admin' = sent by a platform or enterprise admin (may be auto-claimed after the invitee proves
--             the email: OTP / first profile)
--   'qr'    = created by an anonymous QR join submit (claimed ONLY through the emailed link the
--             invitee opens; never auto-claimed)
--   NULL    = legacy row from before this column: treated as link-only (never auto-claimed).
-- Additive, nullable, no backfill.
ALTER TABLE "firm_client_invites" ADD COLUMN IF NOT EXISTS "source" text;
