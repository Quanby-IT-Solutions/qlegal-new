-- Decking: pool uploads are offered to one ENP at a time with an exclusive
-- window, replacing the broadcast free-for-all where the fastest click won.
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "deck_offered_enp_user_id" text;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "deck_offer_expires_at" timestamp;
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "deck_exhausted_at" timestamp;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "document_review_requests" ADD CONSTRAINT "document_review_requests_deck_offered_enp_user_id_users_id_fk" FOREIGN KEY ("deck_offered_enp_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "document_review_requests_deck_offer_expires_at_idx" ON "document_review_requests" USING btree ("deck_offer_expires_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "document_review_deck_turns" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"review_request_id" text NOT NULL,
	"enp_user_id" text NOT NULL,
	"offered_at" timestamp DEFAULT now() NOT NULL,
	"responded_at" timestamp,
	"outcome" text DEFAULT 'offered' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "document_review_deck_turns" ADD CONSTRAINT "document_review_deck_turns_review_request_id_document_review_requests_id_fk" FOREIGN KEY ("review_request_id") REFERENCES "public"."document_review_requests"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "document_review_deck_turns" ADD CONSTRAINT "document_review_deck_turns_enp_user_id_users_id_fk" FOREIGN KEY ("enp_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "document_review_deck_turns_review_enp_uidx" ON "document_review_deck_turns" USING btree ("review_request_id","enp_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "document_review_deck_turns_review_request_id_idx" ON "document_review_deck_turns" USING btree ("review_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "document_review_deck_turns_enp_offered_idx" ON "document_review_deck_turns" USING btree ("enp_user_id","offered_at");
--> statement-breakpoint
ALTER TABLE "document_review_requests" ADD COLUMN IF NOT EXISTS "claim_token" text;
