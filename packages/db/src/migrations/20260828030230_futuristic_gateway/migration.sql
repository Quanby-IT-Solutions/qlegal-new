CREATE TABLE "enp_notarial_attestation_templates" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"enp_user_id" text NOT NULL,
	"notarization_type" text NOT NULL,
	"session_mode" text NOT NULL,
	"signing_mode" text NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "onboarding_partners" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"slug" text NOT NULL,
	"display_name" text NOT NULL,
	"join_token" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "document_review_request_files" ADD COLUMN "document_type" text;--> statement-breakpoint
ALTER TABLE "enp_partner_applications" ADD COLUMN "onboarding_partner_id" text;--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN "onboarding_partner_id" text;--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN "onboarding_partner_locked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "enp_notarial_attestation_templates_enp_user_id_idx" ON "enp_notarial_attestation_templates" ("enp_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "enp_notarial_attestation_templates_key_uidx" ON "enp_notarial_attestation_templates" ("enp_user_id","notarization_type","session_mode","signing_mode","role");--> statement-breakpoint
CREATE UNIQUE INDEX "onboarding_partners_slug_unique" ON "onboarding_partners" ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "onboarding_partners_join_token_unique" ON "onboarding_partners" ("join_token");--> statement-breakpoint
CREATE INDEX "onboarding_partners_is_active_sort_idx" ON "onboarding_partners" ("is_active","sort_order");--> statement-breakpoint
ALTER TABLE "enp_notarial_attestation_templates" ADD CONSTRAINT "enp_notarial_attestation_templates_enp_user_id_users_id_fkey" FOREIGN KEY ("enp_user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "enp_partner_applications" ADD CONSTRAINT "enp_partner_applications_98BRuBZottcT_fkey" FOREIGN KEY ("onboarding_partner_id") REFERENCES "onboarding_partners"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD CONSTRAINT "enp_profiles_onboarding_partner_id_onboarding_partners_id_fkey" FOREIGN KEY ("onboarding_partner_id") REFERENCES "onboarding_partners"("id") ON DELETE SET NULL;