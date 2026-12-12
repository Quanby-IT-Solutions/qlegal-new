-- JuanNotario (JuanPay QR) sign-ups: remember the partner front door an account was registered
-- through, so a tagged client's completed notarized documents carry the JuanNotario footer note.
--   'juannotaryo' = registered on the /juannotaryo page (stamped by the server at sign-up)
--   NULL          = a normal sign-up, or an account that predates this column
-- Additive, nullable, no backfill. Written once at sign-up; never changed by a later sign-in.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "signup_channel" text;
