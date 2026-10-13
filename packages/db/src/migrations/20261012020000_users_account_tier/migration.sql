ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "account_tier" text DEFAULT 'normal' NOT NULL;
