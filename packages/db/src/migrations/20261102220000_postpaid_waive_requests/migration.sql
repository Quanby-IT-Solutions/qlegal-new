CREATE TABLE IF NOT EXISTS "postpaid_waive_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"workspace_sub_org_id" text NOT NULL,
	"ledger_entry_id" text NOT NULL,
	"requested_tokens" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reason" text NOT NULL,
	"decided_by_user_id" text,
	"decided_at" timestamp,
	"rejected_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "postpaid_waive_requests_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
	CONSTRAINT "postpaid_waive_requests_workspace_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("workspace_sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE CASCADE,
	CONSTRAINT "postpaid_waive_requests_ledger_entry_id_client_token_ledger_id_fkey" FOREIGN KEY ("ledger_entry_id") REFERENCES "client_token_ledger"("id") ON DELETE CASCADE,
	CONSTRAINT "postpaid_waive_requests_decided_by_user_id_users_id_fkey" FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "postpaid_waive_requests_status_idx" ON "postpaid_waive_requests" ("status", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "postpaid_waive_requests_ledger_idx" ON "postpaid_waive_requests" ("ledger_entry_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "postpaid_waive_requests_ledger_active_uidx" ON "postpaid_waive_requests" ("ledger_entry_id") WHERE "status" in ('pending', 'approved');
