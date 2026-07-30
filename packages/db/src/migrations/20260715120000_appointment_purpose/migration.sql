ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "appointment_purpose" text DEFAULT 'notarization' NOT NULL;
--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "appointment_purpose" text DEFAULT 'notarization' NOT NULL;
