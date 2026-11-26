-- T-014 review LOW: a new F3 transfer consent revokes only the pending consent for the same ENP
-- from the same target enterprise, so one pending consent per (ENP, target enterprise) instead of
-- one per ENP. Index swap only; no data change (the old index is stricter, so existing rows
-- already satisfy the new one). Runs inside drizzle's migrate transaction, so not CONCURRENTLY;
-- the table is new in T-014 and tiny.
CREATE UNIQUE INDEX IF NOT EXISTS "enterprise_enp_transfer_consents_pending_enp_target_uidx" ON "enterprise_enp_transfer_consents" USING btree ("enp_user_id","sub_org_id") WHERE "status" = 'pending';
--> statement-breakpoint
DROP INDEX IF EXISTS "enterprise_enp_transfer_consents_pending_enp_uidx";
