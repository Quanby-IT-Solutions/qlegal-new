CREATE TABLE IF NOT EXISTS "onboarding_partners" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"slug" text NOT NULL,
	"display_name" text NOT NULL,
	"join_token" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "onboarding_partners_slug_unique" ON "onboarding_partners" ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "onboarding_partners_join_token_unique" ON "onboarding_partners" ("join_token");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "onboarding_partners_is_active_sort_idx" ON "onboarding_partners" ("is_active", "sort_order");--> statement-breakpoint
ALTER TABLE "enp_partner_applications" ADD COLUMN IF NOT EXISTS "onboarding_partner_id" text;--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "onboarding_partner_id" text;--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "onboarding_partner_locked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_partner_applications" ADD CONSTRAINT "enp_partner_applications_onboarding_partner_id_onboarding_partners_id_fkey" FOREIGN KEY ("onboarding_partner_id") REFERENCES "public"."onboarding_partners"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_profiles" ADD CONSTRAINT "enp_profiles_onboarding_partner_id_onboarding_partners_id_fkey" FOREIGN KEY ("onboarding_partner_id") REFERENCES "public"."onboarding_partners"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
INSERT INTO "onboarding_partners" ("id", "slug", "display_name", "join_token", "is_active", "sort_order")
VALUES
	('op_quanbylegal', 'quanbylegal', 'Quanby Legal', 'enp-partner-quanbylegal', true, 0),
	('op_notarioph', 'notario.ph', 'NotarioPH', 'enp-partner-notarioph', true, 1),
	('op_juanpay', 'juanpay', 'JuanPay', 'enp-partner-juanpay', true, 2),
	('op_sbma', 'sbma', 'SBMA', 'enp-partner-sbma', true, 3)
ON CONFLICT ("slug") DO NOTHING;
