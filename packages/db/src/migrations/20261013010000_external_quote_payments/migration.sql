ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "external_payment_details" jsonb;
--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "quote_payment_channel" text DEFAULT 'altpaynet' NOT NULL;
