CREATE TABLE "session_presence_anchors" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"appointment_id" text NOT NULL,
	"enp_user_id" text NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"accuracy_meters" double precision,
	"location_verified" boolean DEFAULT false NOT NULL,
	"liveness_passed" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"captured_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "session_presence_anchor_appointment_uq" ON "session_presence_anchors" ("appointment_id");--> statement-breakpoint
CREATE INDEX "session_presence_anchor_enp_idx" ON "session_presence_anchors" ("enp_user_id");--> statement-breakpoint
CREATE INDEX "session_presence_anchor_captured_at_idx" ON "session_presence_anchors" ("captured_at");--> statement-breakpoint
ALTER TABLE "session_presence_anchors" ADD CONSTRAINT "session_presence_anchors_appointment_id_appointments_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "session_presence_anchors" ADD CONSTRAINT "session_presence_anchors_enp_user_id_users_id_fkey" FOREIGN KEY ("enp_user_id") REFERENCES "users"("id") ON DELETE CASCADE;
