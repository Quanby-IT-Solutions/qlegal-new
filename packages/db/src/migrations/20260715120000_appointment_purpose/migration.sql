ALTER TABLE "document_review_requests" ADD COLUMN "appointment_purpose" text DEFAULT 'notarization' NOT NULL;
--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "appointment_purpose" text DEFAULT 'notarization' NOT NULL;
