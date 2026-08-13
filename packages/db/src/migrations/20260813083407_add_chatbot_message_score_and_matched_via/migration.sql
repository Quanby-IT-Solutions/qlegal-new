CREATE TABLE "doconchain_sub_org_credentials" (
	"sub_organization_uuid" text PRIMARY KEY,
	"doconchain_organization_id" text,
	"name" text NOT NULL,
	"client_key" text NOT NULL,
	"client_secret" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "doconchain_sub_org_invite_claims" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"invite_id" text NOT NULL,
	"email" text NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"user_id" text,
	"doconchain_joined_at" timestamp NOT NULL,
	"claimed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "doconchain_sub_org_invites" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"sub_organization_uuid" text NOT NULL UNIQUE,
	"doconchain_organization_id" text NOT NULL,
	"qlegal_sub_org_id" text,
	"name" text NOT NULL,
	"token" text NOT NULL UNIQUE,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"revoked_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "meeting_signing_screen_share_acknowledgments" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"appointment_id" text NOT NULL,
	"target_kind" text NOT NULL,
	"target_id" text NOT NULL,
	"signer_user_id" text NOT NULL,
	"signer_role" text NOT NULL,
	"acknowledged_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "partner_orders" (
	"id" serial PRIMARY KEY,
	"full_legal_business_name" text NOT NULL,
	"business_type" text NOT NULL,
	"business_type_other" text,
	"address" text NOT NULL,
	"authorized_representative" text NOT NULL,
	"email" text NOT NULL,
	"mobile" text NOT NULL,
	"effective_date" text NOT NULL,
	"initial_term" text NOT NULL,
	"initial_term_other" text,
	"include_white_label" boolean DEFAULT false NOT NULL,
	"white_label_preferred_domain" text,
	"white_label_domain_management" text,
	"white_label_service_description" text,
	"include_api_integration" boolean DEFAULT false NOT NULL,
	"api_system_for_integration" text,
	"api_hosting_type" text,
	"api_preferred_domain" text,
	"api_domain_management" text,
	"api_service_description" text,
	"status" text DEFAULT 'new' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chatbot_messages" ADD COLUMN "top_score" real;--> statement-breakpoint
ALTER TABLE "session_rooms" ADD COLUMN "time_blocks_charged" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "chatbot_messages_role_matched_via_idx" ON "chatbot_messages" ("role","matched_via");--> statement-breakpoint
CREATE INDEX "doconchain_sub_org_credentials_name_idx" ON "doconchain_sub_org_credentials" ("name");--> statement-breakpoint
CREATE INDEX "doconchain_sub_org_invite_claims_invite_idx" ON "doconchain_sub_org_invite_claims" ("invite_id");--> statement-breakpoint
CREATE INDEX "doconchain_sub_org_invite_claims_email_idx" ON "doconchain_sub_org_invite_claims" ("email");--> statement-breakpoint
CREATE INDEX "doconchain_sub_org_invite_claims_user_idx" ON "doconchain_sub_org_invite_claims" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "doconchain_sub_org_invite_claims_invite_email_unique" ON "doconchain_sub_org_invite_claims" ("invite_id","email");--> statement-breakpoint
CREATE INDEX "doconchain_sub_org_invites_token_idx" ON "doconchain_sub_org_invites" ("token");--> statement-breakpoint
CREATE INDEX "doconchain_sub_org_invites_uuid_idx" ON "doconchain_sub_org_invites" ("sub_organization_uuid");--> statement-breakpoint
CREATE INDEX "doconchain_sub_org_invites_qlegal_sub_org_idx" ON "doconchain_sub_org_invites" ("qlegal_sub_org_id");--> statement-breakpoint
CREATE INDEX "meeting_screen_share_ack_appointment_idx" ON "meeting_signing_screen_share_acknowledgments" ("appointment_id");--> statement-breakpoint
CREATE INDEX "meeting_screen_share_ack_signer_idx" ON "meeting_signing_screen_share_acknowledgments" ("signer_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_screen_share_ack_target_signer_uidx" ON "meeting_signing_screen_share_acknowledgments" ("appointment_id","target_kind","target_id","signer_user_id","signer_role");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_intents_external_id_uidx" ON "payment_intents" ("external_id") WHERE "external_id" is not null and "status" = 'succeeded';--> statement-breakpoint
ALTER TABLE "doconchain_sub_org_invite_claims" ADD CONSTRAINT "doconchain_sub_org_invite_claims_cJLlbLXZQiCK_fkey" FOREIGN KEY ("invite_id") REFERENCES "doconchain_sub_org_invites"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "doconchain_sub_org_invite_claims" ADD CONSTRAINT "doconchain_sub_org_invite_claims_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "doconchain_sub_org_invites" ADD CONSTRAINT "doconchain_sub_org_invites_qlegal_sub_org_id_sub_orgs_id_fkey" FOREIGN KEY ("qlegal_sub_org_id") REFERENCES "sub_orgs"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "doconchain_sub_org_invites" ADD CONSTRAINT "doconchain_sub_org_invites_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "meeting_signing_screen_share_acknowledgments" ADD CONSTRAINT "meeting_signing_screen_share_acknowledgments_odaT3Afmi24q_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "meeting_signing_screen_share_acknowledgments" ADD CONSTRAINT "meeting_signing_screen_share_acknowledgments_9C2BrgNp3E65_fkey" FOREIGN KEY ("signer_user_id") REFERENCES "users"("id") ON DELETE CASCADE;