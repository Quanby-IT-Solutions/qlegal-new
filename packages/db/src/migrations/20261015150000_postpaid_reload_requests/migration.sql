CREATE TABLE IF NOT EXISTS "postpaid_reload_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"workspace_sub_org_id" text NOT NULL,
	"requested_tokens" integer NOT NULL,
	"approved_tokens" integer,
	"status" text DEFAULT 'pending' NOT NULL,
	"limit_before_tokens" integer,
	"limit_after_tokens" integer,
	"decided_by_user_id" text,
	"decided_at" timestamp,
	"rejected_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "postpaid_reload_requests_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
	CONSTRAINT "postpaid_reload_requests_workspace_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("workspace_sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE CASCADE,
	CONSTRAINT "postpaid_reload_requests_decided_by_user_id_users_id_fkey" FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "postpaid_reload_requests_status_idx" ON "postpaid_reload_requests" ("status", "created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "postpaid_reload_requests_open_uidx" ON "postpaid_reload_requests" ("user_id", "workspace_sub_org_id") WHERE "status" = 'pending';
