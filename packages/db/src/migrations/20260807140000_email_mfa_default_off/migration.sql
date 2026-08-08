ALTER TABLE "users" ALTER COLUMN "email_mfa_enabled" SET DEFAULT false;
--> statement-breakpoint
UPDATE "users" SET "email_mfa_enabled" = false WHERE "email_mfa_enabled" = true;
