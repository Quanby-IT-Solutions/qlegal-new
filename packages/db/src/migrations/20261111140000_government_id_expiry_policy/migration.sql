-- Government ID expiry policy: dateless-ID review, intake-hold timestamp, ENP notice dedupe.

ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "government_id_review_status" text;
--> statement-breakpoint
ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "government_id_review_note" text;
--> statement-breakpoint
ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "government_id_reviewed_at" timestamp;
--> statement-breakpoint
ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "government_id_reviewed_by_user_id" text;
--> statement-breakpoint
ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "government_id_intake_blocked_at" timestamp;
--> statement-breakpoint

ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "government_id_review_status" text;
--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "government_id_review_note" text;
--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "government_id_reviewed_at" timestamp;
--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "government_id_reviewed_by_user_id" text;
--> statement-breakpoint
ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "government_id_intake_blocked_at" timestamp;
--> statement-breakpoint

ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "client_gov_id_enp_notice" text;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "client_gov_id_enp_notice" text;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "client_profiles"
		ADD CONSTRAINT "client_profiles_government_id_reviewed_by_user_id_users_id_fk"
		FOREIGN KEY ("government_id_reviewed_by_user_id") REFERENCES "users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "enp_profiles"
		ADD CONSTRAINT "enp_profiles_government_id_reviewed_by_user_id_users_id_fk"
		FOREIGN KEY ("government_id_reviewed_by_user_id") REFERENCES "users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
