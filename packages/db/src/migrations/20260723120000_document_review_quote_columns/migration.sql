-- Align document_review_requests with schema: quote/signing fields used by list/shapeMany.
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "signing_mode" text DEFAULT 'live' NOT NULL;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "decline_reason" text;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_sent_at" timestamp;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_notes" text;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_scheduled_at" timestamp;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_proposed_slots" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_duration_minutes" integer;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "quote_appointment_id" text;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "document_review_requests" ADD CONSTRAINT "document_review_requests_quote_appointment_id_fkey" FOREIGN KEY ("quote_appointment_id") REFERENCES "appointments"("id") ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
-- Align appointments with schema fields used by list/shape.
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "quote_sent_at" timestamp;
--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "quote_notes" text;
--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "booking_payment_method" text;
--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "enb_witness_invites_sent_at" timestamp;
