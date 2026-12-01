-- Per-stamp eDST amount (centavos) + ATC on quote/receipt rows.
-- Empty array for legacy rows that only have scalar edst_amount_centavos / edst_atc_code.
ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "edst_stamps" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "document_review_request_files" ADD COLUMN IF NOT EXISTS "edst_stamps" jsonb DEFAULT '[]'::jsonb NOT NULL;
