-- Firm branding: custom dashboard headline/tagline for onboarded firm clients.

ALTER TABLE "sub_orgs"
	ADD COLUMN IF NOT EXISTS "dashboard_headline" text;
--> statement-breakpoint

ALTER TABLE "sub_orgs"
	ADD COLUMN IF NOT EXISTS "dashboard_tagline" text;
