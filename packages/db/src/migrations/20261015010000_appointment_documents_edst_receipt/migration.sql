ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "edst_transaction_no" text;
--> statement-breakpoint
ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "edst_paid_at" timestamp;
--> statement-breakpoint
ALTER TABLE "appointment_documents" ADD COLUMN IF NOT EXISTS "edst_amount_centavos" integer;
