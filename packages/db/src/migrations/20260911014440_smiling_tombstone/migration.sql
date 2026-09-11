CREATE TABLE "adobe_sign_sub_org_credentials" (
	"sub_org_id" text PRIMARY KEY,
	"oauth_client_id" text NOT NULL,
	"oauth_client_secret_encrypted" text NOT NULL,
	"oauth_refresh_token_encrypted" text,
	"api_base_url" text NOT NULL,
	"client_secret_last4" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "adobe_sign_sub_org_credentials_updated_at_idx" ON "adobe_sign_sub_org_credentials" ("updated_at");--> statement-breakpoint
ALTER TABLE "adobe_sign_sub_org_credentials" ADD CONSTRAINT "adobe_sign_sub_org_credentials_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE CASCADE;
