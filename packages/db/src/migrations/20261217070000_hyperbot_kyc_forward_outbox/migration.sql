-- Durable outbox for forwarding HyperVerge KYC results to Quanby Hyper Bot.
-- One row per HyperVerge transaction and forwarded decision. A worker sends pending rows with
-- backoff; a row becomes "sent" only after Hyper Bot answers 2xx, and "failed" after its retries
-- run out. Rows survive restarts. Additive only: one new table + indexes, nothing else changes.

CREATE TABLE IF NOT EXISTS "hyperbot_kyc_forward_outbox" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"hv_transaction_id" text NOT NULL,
	"decision_status" text NOT NULL,
	"application_status" text NOT NULL,
	"source" text DEFAULT 'live' NOT NULL,
	"historical" boolean DEFAULT false NOT NULL,
	"origin" text,
	"payload" jsonb NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp DEFAULT (now() AT TIME ZONE 'UTC') NOT NULL,
	"last_attempt_at" timestamp,
	"last_http_status" integer,
	"last_latency_ms" integer,
	"last_error" text,
	"sent_at" timestamp,
	"failed_at" timestamp,
	"alerted_at" timestamp,
	"created_at" timestamp DEFAULT (now() AT TIME ZONE 'UTC') NOT NULL,
	"updated_at" timestamp DEFAULT (now() AT TIME ZONE 'UTC') NOT NULL,
	CONSTRAINT "hyperbot_kyc_forward_outbox_state_chk" CHECK ("state" IN ('pending', 'sent', 'failed')),
	CONSTRAINT "hyperbot_kyc_forward_outbox_source_chk" CHECK ("source" IN ('live', 'backfill'))
);

CREATE UNIQUE INDEX IF NOT EXISTS "hyperbot_kyc_forward_outbox_txn_decision_uidx"
	ON "hyperbot_kyc_forward_outbox" ("hv_transaction_id", "decision_status");

CREATE INDEX IF NOT EXISTS "hyperbot_kyc_forward_outbox_due_idx"
	ON "hyperbot_kyc_forward_outbox" ("state", "next_attempt_at");

CREATE INDEX IF NOT EXISTS "hyperbot_kyc_forward_outbox_sent_at_idx"
	ON "hyperbot_kyc_forward_outbox" ("sent_at");

-- Backend-only table (the API connects as the table owner, which bypasses RLS). No policies, so the
-- Supabase Data API roles (anon, authenticated) cannot read or write it.
ALTER TABLE "hyperbot_kyc_forward_outbox" ENABLE ROW LEVEL SECURITY;
