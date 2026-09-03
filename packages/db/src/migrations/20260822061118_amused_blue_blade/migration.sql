CREATE TABLE "enterprise_intake_submissions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"token_id" text NOT NULL,
	"sub_org_id" text NOT NULL,
	"workflow_id" text NOT NULL,
	"client_user_id" text NOT NULL,
	"employee_label" text NOT NULL,
	"form_values_json" jsonb NOT NULL,
	"rendered_file_object_id" text,
	"assigned_enp_user_id" text,
	"document_review_request_id" text,
	"appointment_id" text,
	"status" text DEFAULT 'submitted' NOT NULL,
	"error_message" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "enterprise_intake_tokens" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"sub_org_id" text NOT NULL,
	"workflow_id" text NOT NULL,
	"token" text NOT NULL,
	"employee_label" text NOT NULL,
	"override_enp_user_id" text,
	"created_by_user_id" text NOT NULL,
	"revoked_at" timestamp,
	"last_used_at" timestamp,
	"use_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "enterprise_intake_workflows" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"sub_org_id" text NOT NULL,
	"legal_template_form_id" text,
	"default_enp_user_id" text,
	"enp_assignment_strategy" text DEFAULT 'designated' NOT NULL,
	"fields_json" jsonb NOT NULL,
	"document_title" text NOT NULL,
	"notarization_type" text DEFAULT 'acknowledgment' NOT NULL,
	"enp_document_type_ids_json" jsonb DEFAULT '[]' NOT NULL,
	"downstream_kind" text DEFAULT 'document_review' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_round_robin_enp_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "firm_client_invites" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"sub_org_id" text NOT NULL,
	"email" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"accepted_at" timestamp,
	"user_id" text,
	"invited_by_enp_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_token_ledger" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"amount_tokens" integer NOT NULL,
	"balance_after_tokens" integer NOT NULL,
	"entry_type" text NOT NULL,
	"supply_request_id" text,
	"allocation_request_id" text,
	"actor_user_id" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_token_supply_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"requested_by_user_id" text NOT NULL,
	"requested_tokens" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_by_user_id" text,
	"decided_at" timestamp,
	"rejected_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_token_wallets" (
	"id" text PRIMARY KEY DEFAULT 'notarioph',
	"available_tokens" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_token_ledger" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"amount_tokens" integer NOT NULL,
	"balance_after_tokens" integer NOT NULL,
	"entry_type" text NOT NULL,
	"supply_request_id" text,
	"actor_user_id" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_token_wallets" (
	"id" text PRIMARY KEY DEFAULT 'default',
	"available_tokens" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "appointment_documents" ADD COLUMN "edst_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "client_profiles" ADD COLUMN "firm_sub_org_id" text;--> statement-breakpoint
ALTER TABLE "client_profiles" ADD COLUMN "invited_by_enp_user_id" text;--> statement-breakpoint
ALTER TABLE "client_profiles" ADD COLUMN "government_id_type" text;--> statement-breakpoint
ALTER TABLE "client_profiles" ADD COLUMN "government_id_expiry_kind" text DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "document_review_request_files" ADD COLUMN "edst_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN "government_id_type" text;--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN "government_id_expiry_kind" text DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN "client_join_token" text;--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD COLUMN "id_image_back_file_id" text;--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD COLUMN "ocr_json" jsonb;--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD COLUMN "kyc_artifacts_synced_at" timestamp;--> statement-breakpoint
ALTER TABLE "sub_orgs" ADD COLUMN "primary_color" text;--> statement-breakpoint
ALTER TABLE "sub_orgs" ADD COLUMN "accent_color" text;--> statement-breakpoint
ALTER TABLE "sub_orgs" ADD COLUMN "logo_file_object_id" text;--> statement-breakpoint
ALTER TABLE "sub_orgs" ADD COLUMN "client_join_token" text;--> statement-breakpoint
DROP INDEX "sub_org_token_allocation_requests_open_uidx";--> statement-breakpoint
CREATE UNIQUE INDEX "sub_org_token_allocation_requests_open_uidx" ON "sub_org_token_allocation_requests" ("sub_org_id") WHERE "status" = 'pending';--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD CONSTRAINT "enp_profiles_client_join_token_key" UNIQUE("client_join_token");--> statement-breakpoint
CREATE INDEX "client_profiles_firm_sub_org_id_idx" ON "client_profiles" ("firm_sub_org_id");--> statement-breakpoint
CREATE INDEX "client_profiles_invited_by_enp_user_id_idx" ON "client_profiles" ("invited_by_enp_user_id");--> statement-breakpoint
CREATE INDEX "enterprise_intake_submissions_sub_org_id_idx" ON "enterprise_intake_submissions" ("sub_org_id");--> statement-breakpoint
CREATE INDEX "enterprise_intake_submissions_client_user_id_idx" ON "enterprise_intake_submissions" ("client_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "enterprise_intake_submissions_client_token_unique" ON "enterprise_intake_submissions" ("client_user_id","token_id");--> statement-breakpoint
CREATE UNIQUE INDEX "enterprise_intake_tokens_token_unique" ON "enterprise_intake_tokens" ("token");--> statement-breakpoint
CREATE INDEX "enterprise_intake_tokens_sub_org_id_idx" ON "enterprise_intake_tokens" ("sub_org_id");--> statement-breakpoint
CREATE INDEX "enterprise_intake_tokens_workflow_id_idx" ON "enterprise_intake_tokens" ("workflow_id");--> statement-breakpoint
CREATE UNIQUE INDEX "enterprise_intake_workflows_sub_org_id_unique" ON "enterprise_intake_workflows" ("sub_org_id");--> statement-breakpoint
CREATE INDEX "firm_client_invites_sub_org_id_idx" ON "firm_client_invites" ("sub_org_id");--> statement-breakpoint
CREATE INDEX "firm_client_invites_email_idx" ON "firm_client_invites" ("email");--> statement-breakpoint
CREATE INDEX "firm_client_invites_invited_by_enp_user_id_idx" ON "firm_client_invites" ("invited_by_enp_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "firm_client_invites_token_hash_unique" ON "firm_client_invites" ("token_hash");--> statement-breakpoint
CREATE INDEX "platform_token_ledger_entry_type_idx" ON "platform_token_ledger" ("entry_type");--> statement-breakpoint
CREATE INDEX "platform_token_ledger_created_at_idx" ON "platform_token_ledger" ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "platform_token_ledger_supply_request_uidx" ON "platform_token_ledger" ("supply_request_id") WHERE "supply_request_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "platform_token_ledger_allocation_uidx" ON "platform_token_ledger" ("allocation_request_id") WHERE "allocation_request_id" is not null;--> statement-breakpoint
CREATE INDEX "platform_token_supply_requests_status_idx" ON "platform_token_supply_requests" ("status");--> statement-breakpoint
CREATE INDEX "platform_token_supply_requests_requested_by_idx" ON "platform_token_supply_requests" ("requested_by_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sub_orgs_client_join_token_unique" ON "sub_orgs" ("client_join_token");--> statement-breakpoint
CREATE INDEX "warehouse_token_ledger_entry_type_idx" ON "warehouse_token_ledger" ("entry_type");--> statement-breakpoint
CREATE INDEX "warehouse_token_ledger_created_at_idx" ON "warehouse_token_ledger" ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_token_ledger_supply_request_uidx" ON "warehouse_token_ledger" ("supply_request_id") WHERE "supply_request_id" is not null;--> statement-breakpoint
ALTER TABLE "client_profiles" ADD CONSTRAINT "client_profiles_firm_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("firm_sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "client_profiles" ADD CONSTRAINT "client_profiles_invited_by_enp_user_id_users_id_fkey" FOREIGN KEY ("invited_by_enp_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "enterprise_intake_submissions" ADD CONSTRAINT "enterprise_intake_submissions_FzfrNGN4jYj4_fkey" FOREIGN KEY ("token_id") REFERENCES "enterprise_intake_tokens"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "enterprise_intake_submissions" ADD CONSTRAINT "enterprise_intake_submissions_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "enterprise_intake_submissions" ADD CONSTRAINT "enterprise_intake_submissions_YEEoZEPdAKui_fkey" FOREIGN KEY ("workflow_id") REFERENCES "enterprise_intake_workflows"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "enterprise_intake_submissions" ADD CONSTRAINT "enterprise_intake_submissions_client_user_id_users_id_fkey" FOREIGN KEY ("client_user_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "enterprise_intake_submissions" ADD CONSTRAINT "enterprise_intake_submissions_GGrrB1hnPlOu_fkey" FOREIGN KEY ("assigned_enp_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "enterprise_intake_tokens" ADD CONSTRAINT "enterprise_intake_tokens_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "enterprise_intake_tokens" ADD CONSTRAINT "enterprise_intake_tokens_TAKu0XVgKLJB_fkey" FOREIGN KEY ("workflow_id") REFERENCES "enterprise_intake_workflows"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "enterprise_intake_tokens" ADD CONSTRAINT "enterprise_intake_tokens_override_enp_user_id_users_id_fkey" FOREIGN KEY ("override_enp_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "enterprise_intake_tokens" ADD CONSTRAINT "enterprise_intake_tokens_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "enterprise_intake_workflows" ADD CONSTRAINT "enterprise_intake_workflows_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "enterprise_intake_workflows" ADD CONSTRAINT "enterprise_intake_workflows_default_enp_user_id_users_id_fkey" FOREIGN KEY ("default_enp_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "firm_client_invites" ADD CONSTRAINT "firm_client_invites_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "firm_client_invites" ADD CONSTRAINT "firm_client_invites_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "firm_client_invites" ADD CONSTRAINT "firm_client_invites_invited_by_enp_user_id_users_id_fkey" FOREIGN KEY ("invited_by_enp_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "hyperverge_transactions" ADD CONSTRAINT "hyperverge_transactions_zxS0kRW38Qbi_fkey" FOREIGN KEY ("id_image_back_file_id") REFERENCES "file_objects"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "platform_token_ledger" ADD CONSTRAINT "platform_token_ledger_xFIiJVZXil24_fkey" FOREIGN KEY ("supply_request_id") REFERENCES "platform_token_supply_requests"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "platform_token_ledger" ADD CONSTRAINT "platform_token_ledger_6cChMcaReMqy_fkey" FOREIGN KEY ("allocation_request_id") REFERENCES "sub_org_token_allocation_requests"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "platform_token_ledger" ADD CONSTRAINT "platform_token_ledger_actor_user_id_users_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "platform_token_supply_requests" ADD CONSTRAINT "platform_token_supply_requests_F2IYydcyLioQ_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "platform_token_supply_requests" ADD CONSTRAINT "platform_token_supply_requests_decided_by_user_id_users_id_fkey" FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "sub_orgs" ADD CONSTRAINT "sub_orgs_logo_file_object_id_file_objects_id_fkey" FOREIGN KEY ("logo_file_object_id") REFERENCES "file_objects"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "warehouse_token_ledger" ADD CONSTRAINT "warehouse_token_ledger_MERYZw7bJzFk_fkey" FOREIGN KEY ("supply_request_id") REFERENCES "platform_token_supply_requests"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "warehouse_token_ledger" ADD CONSTRAINT "warehouse_token_ledger_actor_user_id_users_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL;