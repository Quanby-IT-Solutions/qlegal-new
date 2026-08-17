ALTER TABLE "sub_orgs" ADD COLUMN IF NOT EXISTS "client_join_token" text;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sub_orgs_client_join_token_unique" ON "sub_orgs" ("client_join_token");
