-- Token allocations from NotarioPH are grants, not paid quotes.
UPDATE "sub_org_token_allocation_requests"
SET "status" = 'cancelled', "updated_at" = now()
WHERE "status" = 'quoted';
--> statement-breakpoint
DROP INDEX IF EXISTS "sub_org_token_allocation_requests_open_uidx";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sub_org_token_allocation_requests_open_uidx"
ON "sub_org_token_allocation_requests" ("sub_org_id")
WHERE "status" = 'pending';
