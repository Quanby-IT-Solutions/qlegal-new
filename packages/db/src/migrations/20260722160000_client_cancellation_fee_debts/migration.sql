CREATE TABLE IF NOT EXISTS "client_cancellation_fee_debts" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"client_user_id" text NOT NULL,
	"source_appointment_id" text NOT NULL,
	"enp_user_id" text NOT NULL,
	"amount_php" integer NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"collected_on_appointment_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "client_cancellation_fee_debts" ADD CONSTRAINT "client_cancellation_fee_debts_client_user_id_users_id_fk" FOREIGN KEY ("client_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "client_cancellation_fee_debts" ADD CONSTRAINT "client_cancellation_fee_debts_source_appointment_id_appointments_id_fk" FOREIGN KEY ("source_appointment_id") REFERENCES "public"."appointments"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "client_cancellation_fee_debts" ADD CONSTRAINT "client_cancellation_fee_debts_enp_user_id_users_id_fk" FOREIGN KEY ("enp_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "client_cancellation_fee_debts" ADD CONSTRAINT "client_cancellation_fee_debts_collected_on_appointment_id_appointments_id_fk" FOREIGN KEY ("collected_on_appointment_id") REFERENCES "public"."appointments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_cancellation_fee_debts_client_status_idx" ON "client_cancellation_fee_debts" USING btree ("client_user_id","status");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "client_cancellation_fee_debts_source_uidx" ON "client_cancellation_fee_debts" USING btree ("source_appointment_id");
