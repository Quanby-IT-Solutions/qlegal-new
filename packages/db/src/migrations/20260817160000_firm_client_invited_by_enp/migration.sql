ALTER TABLE "enp_profiles" ADD COLUMN IF NOT EXISTS "client_join_token" text;--> statement-breakpoint
ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "invited_by_enp_user_id" text;--> statement-breakpoint
ALTER TABLE "firm_client_invites" ADD COLUMN IF NOT EXISTS "invited_by_enp_user_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "enp_profiles_client_join_token_unique" ON "enp_profiles" ("client_join_token");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_profiles_invited_by_enp_user_id_idx" ON "client_profiles" ("invited_by_enp_user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "firm_client_invites_invited_by_enp_user_id_idx" ON "firm_client_invites" ("invited_by_enp_user_id");--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "client_profiles" ADD CONSTRAINT "client_profiles_invited_by_enp_user_id_users_id_fkey" FOREIGN KEY ("invited_by_enp_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "firm_client_invites" ADD CONSTRAINT "firm_client_invites_invited_by_enp_user_id_users_id_fkey" FOREIGN KEY ("invited_by_enp_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
