ALTER TABLE "enp_partner_applications" ADD COLUMN IF NOT EXISTS "sub_org_id" text;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_partner_applications" ADD CONSTRAINT "enp_partner_applications_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
