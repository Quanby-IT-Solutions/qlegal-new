-- T-014 review: validate the M3 pairing FKs that 20261125140200_job_enp_firm_pairing adds NOT VALID.
-- VALIDATE takes SHARE UPDATE EXCLUSIVE (reads/writes continue) while it scans the table.
-- NOTE for Rocket: drizzle's migrator runs every pending migration in ONE transaction, so if this
-- runs in the same `migrate` as 20261125140200, the stronger lock from ADD CONSTRAINT is still
-- held while this validates. For large tables, apply 20261125140200 first, then run this one in a
-- separate migrate/deploy (or by hand at low traffic). On a DB where the FKs were already added as
-- valid (older 20261125140200), this is a no-op.
ALTER TABLE "appointments" VALIDATE CONSTRAINT "appointments_enp_firm_sub_org_id_sub_orgs_id_fk";
--> statement-breakpoint
ALTER TABLE "document_review_requests" VALIDATE CONSTRAINT "document_review_requests_enp_firm_sub_org_id_sub_orgs_id_fk";
