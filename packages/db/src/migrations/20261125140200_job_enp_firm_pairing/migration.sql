-- T-014: remember the ENP's firm and the pairing basis on jobs, so a booking between a company
-- client and a department ENP stays visible to the ENP's firm workspace. Nullable, no backfill
-- here (existing jobs keep matching on workspace_sub_org_id). Optional backfill with dry run:
-- packages/db/scripts/t014-backfill-job-enp-firm.sql (run by hand, staging first).
-- The FKs are added NOT VALID (no scan of appointments / document_review_requests under the
-- ADD CONSTRAINT lock); 20261126090200_job_enp_firm_pairing_validate_fks validates them.
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "enp_firm_sub_org_id" text;
--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "pairing_basis" text;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "enp_firm_sub_org_id" text;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "pairing_basis" text;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "appointments" ADD CONSTRAINT "appointments_enp_firm_sub_org_id_sub_orgs_id_fk" FOREIGN KEY ("enp_firm_sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE set null ON UPDATE no action NOT VALID;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "document_review_requests" ADD CONSTRAINT "document_review_requests_enp_firm_sub_org_id_sub_orgs_id_fk" FOREIGN KEY ("enp_firm_sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE set null ON UPDATE no action NOT VALID;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "appointments_enp_firm_sub_org_id_idx" ON "appointments" USING btree ("enp_firm_sub_org_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "document_review_requests_enp_firm_sub_org_id_idx" ON "document_review_requests" USING btree ("enp_firm_sub_org_id");
