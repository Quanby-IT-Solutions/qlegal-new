CREATE TABLE IF NOT EXISTS "tlpe_saved_cards" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"tlpe_reference" text,
	"masked_pan" text,
	"brand_label" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tlpe_saved_cards_user_id_idx" ON "tlpe_saved_cards" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tlpe_saved_cards_status_idx" ON "tlpe_saved_cards" ("status");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "tlpe_saved_cards_tlpe_reference_uidx" ON "tlpe_saved_cards" ("tlpe_reference") WHERE "tlpe_reference" is not null;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "tlpe_saved_cards" ADD CONSTRAINT "tlpe_saved_cards_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
