ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "appointment_cancellation_count" integer NOT NULL DEFAULT 0;

ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "cancelled_by" text;

CREATE TABLE IF NOT EXISTS "client_wallets" (
	"user_id" text PRIMARY KEY NOT NULL,
	"available_balance_php" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
 ALTER TABLE "client_wallets" ADD CONSTRAINT "client_wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "client_wallet_ledger" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"amount_php" integer NOT NULL,
	"balance_after_php" integer NOT NULL,
	"remaining_php" integer,
	"entry_type" text NOT NULL,
	"appointment_id" text,
	"payment_intent_id" text,
	"refund_request_id" text,
	"source_ledger_id" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
 ALTER TABLE "client_wallet_ledger" ADD CONSTRAINT "client_wallet_ledger_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
 ALTER TABLE "client_wallet_ledger" ADD CONSTRAINT "client_wallet_ledger_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
 ALTER TABLE "client_wallet_ledger" ADD CONSTRAINT "client_wallet_ledger_payment_intent_id_payment_intents_id_fk" FOREIGN KEY ("payment_intent_id") REFERENCES "public"."payment_intents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
 ALTER TABLE "client_wallet_ledger" ADD CONSTRAINT "client_wallet_ledger_refund_request_id_payment_refund_requests_id_fk" FOREIGN KEY ("refund_request_id") REFERENCES "public"."payment_refund_requests"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;

CREATE INDEX IF NOT EXISTS "client_wallet_ledger_user_id_idx" ON "client_wallet_ledger" USING btree ("user_id");
CREATE INDEX IF NOT EXISTS "client_wallet_ledger_entry_type_idx" ON "client_wallet_ledger" USING btree ("entry_type");
CREATE INDEX IF NOT EXISTS "client_wallet_ledger_payment_intent_idx" ON "client_wallet_ledger" USING btree ("payment_intent_id");
CREATE INDEX IF NOT EXISTS "client_wallet_ledger_appointment_idx" ON "client_wallet_ledger" USING btree ("appointment_id");

-- Migrate existing soft ENP-cancel credits into QLegal Wallet (idempotent per payment_intent)
WITH soft_credits AS (
	SELECT
		pi.id AS payment_intent_id,
		pi.user_id,
		FLOOR(pi.amount)::integer AS amount_php,
		COALESCE(pi.paid_at, pi.created_at, now()) AS credited_at,
		pi.metadata
	FROM "payment_intents" pi
	WHERE pi.purpose = 'meeting_session'
	  AND pi.status = 'succeeded'
	  AND pi.appointment_id IS NULL
	  AND pi.consumed_at IS NULL
	  AND NOT EXISTS (
		SELECT 1 FROM "client_wallet_ledger" l
		WHERE l.payment_intent_id = pi.id
		  AND l.entry_type IN ('cancel_credit', 'migration')
	  )
),
inserted_ledger AS (
	INSERT INTO "client_wallet_ledger" (
		"user_id",
		"amount_php",
		"balance_after_php",
		"remaining_php",
		"entry_type",
		"payment_intent_id",
		"metadata",
		"created_at"
	)
	SELECT
		sc.user_id,
		sc.amount_php,
		sc.amount_php,
		sc.amount_php,
		'migration',
		sc.payment_intent_id,
		jsonb_build_object(
			'migratedFromSoftCredit', true,
			'releasedFromAppointmentId', sc.metadata->>'releasedFromAppointmentId'
		),
		sc.credited_at
	FROM soft_credits sc
	RETURNING user_id, amount_php
),
sums AS (
	SELECT user_id, SUM(amount_php)::integer AS total_php
	FROM inserted_ledger
	GROUP BY user_id
)
INSERT INTO "client_wallets" ("user_id", "available_balance_php", "created_at", "updated_at")
SELECT s.user_id, s.total_php, now(), now()
FROM sums s
ON CONFLICT ("user_id") DO UPDATE SET
	"available_balance_php" = "client_wallets"."available_balance_php" + EXCLUDED."available_balance_php",
	"updated_at" = now();
