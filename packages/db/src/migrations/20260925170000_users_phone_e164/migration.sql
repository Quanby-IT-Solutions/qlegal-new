-- Contact phone for platform roles (sub_org_admin, etc.) without ENP/client profiles.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "phone_e164" text;
