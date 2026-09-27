ALTER TABLE "users" ALTER COLUMN "email_mfa_enabled" SET DEFAULT true;
--> statement-breakpoint
UPDATE "users" SET "email_mfa_enabled" = true WHERE "email_mfa_enabled" = false;
