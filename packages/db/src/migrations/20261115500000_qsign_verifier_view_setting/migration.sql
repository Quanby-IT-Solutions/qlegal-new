-- The principal's consent for verifiers to open the full qsign-sealed document (SC QR
-- Verification V3, Tier 1 "View document"): always / 24h / 1w / off, default always.
-- Existing rows take the default ('always'), so documents sealed before this keep working.
-- The access log gains a view_setting_changed event (with old/new/expiry in metadata) and a
-- dashboard channel for changes made from the principal's or ENP's dashboard.
-- Additive only. ADD COLUMN with a constant default does not rewrite the table (PG 11+).

ALTER TABLE "qsign_document_access"
	ADD COLUMN IF NOT EXISTS "verifier_view_mode" text DEFAULT 'always' NOT NULL;
--> statement-breakpoint

ALTER TABLE "qsign_document_access"
	ADD COLUMN IF NOT EXISTS "verifier_view_expires_at" timestamp;
--> statement-breakpoint

ALTER TABLE "qsign_document_access"
	ADD COLUMN IF NOT EXISTS "verifier_view_changed_at" timestamp;
--> statement-breakpoint

ALTER TABLE "qsign_document_access"
	ADD COLUMN IF NOT EXISTS "verifier_view_changed_by_user_id" text REFERENCES "users"("id") ON DELETE SET NULL;
--> statement-breakpoint

ALTER TABLE "qsign_document_access"
	DROP CONSTRAINT IF EXISTS "qsign_document_access_verifier_view_mode_chk";
--> statement-breakpoint

ALTER TABLE "qsign_document_access"
	ADD CONSTRAINT "qsign_document_access_verifier_view_mode_chk"
	CHECK ("verifier_view_mode" IN ('always', '24h', '1w', 'off'));
--> statement-breakpoint

ALTER TABLE "qsign_document_access_events"
	ADD COLUMN IF NOT EXISTS "metadata" jsonb;
--> statement-breakpoint

ALTER TABLE "qsign_document_access_events"
	DROP CONSTRAINT IF EXISTS "qsign_document_access_events_event_chk";
--> statement-breakpoint

ALTER TABLE "qsign_document_access_events"
	ADD CONSTRAINT "qsign_document_access_events_event_chk"
	CHECK ("event" IN ('password_failed', 'password_verified', 'opened', 'viewed', 'downloaded', 'certificate_downloaded', 'view_setting_changed'));
--> statement-breakpoint

ALTER TABLE "qsign_document_access_events"
	DROP CONSTRAINT IF EXISTS "qsign_document_access_events_channel_chk";
--> statement-breakpoint

ALTER TABLE "qsign_document_access_events"
	ADD CONSTRAINT "qsign_document_access_events_channel_chk"
	CHECK ("channel" IN ('verify_page', 'enb', 'quicksign', 'meeting', 'compliance', 'dashboard'));
