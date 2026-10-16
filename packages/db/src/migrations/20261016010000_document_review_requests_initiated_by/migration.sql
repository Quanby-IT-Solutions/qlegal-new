ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "initiated_by" text DEFAULT 'client' NOT NULL;
