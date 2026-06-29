CREATE TABLE "contract_copilot_runs" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text NOT NULL,
	"sub_org_id" text,
	"action" text NOT NULL,
	"status" text NOT NULL,
	"failure_reason" text,
	"input_json" jsonb NOT NULL,
	"output_json" jsonb,
	"model" text,
	"tokens_used" integer,
	"risk_level" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "contract_copilot_runs_user_id_idx" ON "contract_copilot_runs" ("user_id");--> statement-breakpoint
CREATE INDEX "contract_copilot_runs_sub_org_id_idx" ON "contract_copilot_runs" ("sub_org_id");--> statement-breakpoint
ALTER TABLE "contract_copilot_runs" ADD CONSTRAINT "contract_copilot_runs_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "contract_copilot_runs" ADD CONSTRAINT "contract_copilot_runs_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE SET NULL;
