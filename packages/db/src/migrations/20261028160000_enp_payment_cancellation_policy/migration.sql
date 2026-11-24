-- Per-ENP payment and cancellation policy shown later on booking and quotes.
-- Nullable text; blank means the platform default is used.
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "payment_cancellation_policy" text;
