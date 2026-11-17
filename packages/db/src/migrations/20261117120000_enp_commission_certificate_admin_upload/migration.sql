-- A superadmin can upload a commission certificate for a user, which approves it at once (T-007
-- scope addition). This records who uploaded the current file so the user's dashboard and
-- certificate card can say it was uploaded for them. Null means the user uploaded it themselves,
-- which is every existing row: nothing is backfilled.
-- Additive and idempotent (expand step). Not applied here; Atlas applies.

ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "commission_certificate_uploaded_by_user_id" text REFERENCES "users"("id") ON DELETE SET NULL;
