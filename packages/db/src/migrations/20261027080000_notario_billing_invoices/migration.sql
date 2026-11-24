CREATE TABLE IF NOT EXISTS "notario_billing_webhook_events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"event_type" text NOT NULL,
	"invoice_number" text,
	"received_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "notario_billing_invoices" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"invoice_number" text NOT NULL,
	"enp_user_id" text NOT NULL,
	"enp_email" text,
	"status" text DEFAULT 'issued' NOT NULL,
	"period_start" timestamp,
	"period_end" timestamp,
	"due_at" timestamp,
	"issued_at" timestamp,
	"subtotal_php" integer DEFAULT 0 NOT NULL,
	"vat_php" integer DEFAULT 0 NOT NULL,
	"total_php" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'PHP' NOT NULL,
	"pay_url" text,
	"qr_code_url" text,
	"public_url" text,
	"lines" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"last_reminder_sent_at" timestamp,
	"payment_reported_at" timestamp,
	"raw_payload" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "notario_billing_invoices" ADD CONSTRAINT "notario_billing_invoices_enp_user_id_users_id_fk" FOREIGN KEY ("enp_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "notario_billing_invoices_invoice_number_unique" ON "notario_billing_invoices" ("invoice_number");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notario_billing_invoices_enp_user_id_idx" ON "notario_billing_invoices" ("enp_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notario_billing_invoices_status_idx" ON "notario_billing_invoices" ("status","due_at");
