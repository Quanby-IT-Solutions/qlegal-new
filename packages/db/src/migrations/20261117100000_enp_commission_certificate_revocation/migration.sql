-- A superadmin can revoke an approved commission certificate (T-007). `revoked` is a new value of
-- the existing text column `commission_certificate_status`, so it needs no enum change; this adds
-- who revoked it, when and why, a notice-delivery marker, and a revision for compare-and-swap.
-- The revocation fields stay set through a replacement upload and re-review; only a superadmin
-- re-approval clears them. Nothing is backfilled: every existing row keeps its status.
-- Additive and idempotent (expand step). Not applied here; Atlas applies.

ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "commission_certificate_revision" integer NOT NULL DEFAULT 0,
	ADD COLUMN IF NOT EXISTS "commission_certificate_revoked_at" timestamp,
	ADD COLUMN IF NOT EXISTS "commission_certificate_revoked_by_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
	ADD COLUMN IF NOT EXISTS "commission_certificate_revocation_reason" text,
	ADD COLUMN IF NOT EXISTS "commission_certificate_revocation_notified_at" timestamp;
