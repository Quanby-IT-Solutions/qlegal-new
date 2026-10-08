ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "vat_registration_type" text DEFAULT 'non_vat' NOT NULL;
--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "tin" text;
--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "quote_vat_applied" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_vat_applied" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "enb_access_requests" ADD COLUMN IF NOT EXISTS "quote_vat_applied" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- Quotes sent before ENP VAT status existed were billed with VAT; keep their totals unchanged.
UPDATE "appointments" SET "quote_vat_applied" = true WHERE "quote_sent_at" IS NOT NULL;
--> statement-breakpoint
UPDATE "document_review_requests" SET "quote_vat_applied" = true WHERE "quote_sent_at" IS NOT NULL;
--> statement-breakpoint
UPDATE "enb_access_requests" SET "quote_vat_applied" = true WHERE "quote_sent_at" IS NOT NULL;
