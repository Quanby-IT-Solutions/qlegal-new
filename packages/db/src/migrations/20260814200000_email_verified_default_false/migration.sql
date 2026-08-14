-- ATH-6 / AUTH-07: new accounts start unverified. Existing rows keep their
-- current email_verified value (grandfathered — do not flip historical accounts).
ALTER TABLE "users" ALTER COLUMN "email_verified" SET DEFAULT false;
