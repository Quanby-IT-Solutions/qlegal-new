CREATE TABLE IF NOT EXISTS "doconchain_sub_org_credentials" (
	"sub_organization_uuid" text PRIMARY KEY NOT NULL,
	"doconchain_organization_id" text,
	"name" text NOT NULL,
	"client_key" text NOT NULL,
	"client_secret" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "doconchain_sub_org_credentials_name_idx" ON "doconchain_sub_org_credentials" ("name");
