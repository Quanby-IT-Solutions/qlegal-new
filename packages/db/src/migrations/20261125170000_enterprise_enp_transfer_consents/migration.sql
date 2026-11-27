-- T-014 F3: one-time transfer consent for an ENP who already belongs to another enterprise.
-- Bound to that ENP (user id + email), sha256-hashed token, 7-day expiry, consumed on claim,
-- revoked when a newer transfer is sent for the same ENP. The standing ENP join link
-- (enterprise_enp_invites) is unchanged.
CREATE TABLE IF NOT EXISTS "enterprise_enp_transfer_consents" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"sub_org_id" text NOT NULL,
	"enp_user_id" text NOT NULL,
	"invitee_email" text NOT NULL,
	"from_sub_org_id" text,
	"token_hash" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"requested_by_user_id" text,
	"decided_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enterprise_enp_transfer_consents" ADD CONSTRAINT "enterprise_enp_transfer_consents_sub_org_id_sub_orgs_id_fk" FOREIGN KEY ("sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enterprise_enp_transfer_consents" ADD CONSTRAINT "enterprise_enp_transfer_consents_enp_user_id_users_id_fk" FOREIGN KEY ("enp_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enterprise_enp_transfer_consents" ADD CONSTRAINT "enterprise_enp_transfer_consents_from_sub_org_id_sub_orgs_id_fk" FOREIGN KEY ("from_sub_org_id") REFERENCES "public"."sub_orgs"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enterprise_enp_transfer_consents" ADD CONSTRAINT "enterprise_enp_transfer_consents_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "enterprise_enp_transfer_consents_token_hash_unique" ON "enterprise_enp_transfer_consents" USING btree ("token_hash");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enterprise_enp_transfer_consents_sub_org_id_idx" ON "enterprise_enp_transfer_consents" USING btree ("sub_org_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "enterprise_enp_transfer_consents_pending_enp_uidx" ON "enterprise_enp_transfer_consents" USING btree ("enp_user_id") WHERE "status" = 'pending';
