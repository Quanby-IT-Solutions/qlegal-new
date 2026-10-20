-- Which DocOnChain organization holds the ENP's account (parent org vs firm sub-org).
-- Decides which client key mints the ENP's JWT instead of guessing from the active workspace.
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "doconchain_org_scope" text;
--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "doconchain_org_scope_updated_at" timestamp;
