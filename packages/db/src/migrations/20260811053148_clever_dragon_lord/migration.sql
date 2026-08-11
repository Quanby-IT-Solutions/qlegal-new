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
CREATE INDEX "meeting_screen_share_ack_appointment_idx" ON "meeting_signing_screen_share_acknowledgments" ("appointment_id");--> statement-breakpoint
CREATE INDEX "meeting_screen_share_ack_signer_idx" ON "meeting_signing_screen_share_acknowledgments" ("signer_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_screen_share_ack_target_signer_uidx" ON "meeting_signing_screen_share_acknowledgments" ("appointment_id","target_kind","target_id","signer_user_id","signer_role");--> statement-breakpoint
ALTER TABLE "meeting_signing_screen_share_acknowledgments" ADD CONSTRAINT "meeting_signing_screen_share_acknowledgments_odaT3Afmi24q_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "meeting_signing_screen_share_acknowledgments" ADD CONSTRAINT "meeting_signing_screen_share_acknowledgments_9C2BrgNp3E65_fkey" FOREIGN KEY ("signer_user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
