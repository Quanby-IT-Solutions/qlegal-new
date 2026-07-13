CREATE TABLE "livekit_webhook_events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"event_type" text NOT NULL,
	"received_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "livekit_webhook_events_received_at_idx" ON "livekit_webhook_events" USING btree ("received_at");
--> statement-breakpoint
CREATE TABLE "livekit_participant_sessions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"join_event_id" text,
	"session_room_id" text NOT NULL,
	"appointment_id" text NOT NULL,
	"enp_user_id" text NOT NULL,
	"participant_user_id" text NOT NULL,
	"participant_role" text DEFAULT 'unknown' NOT NULL,
	"livekit_participant_sid" text NOT NULL,
	"joined_at" timestamp NOT NULL,
	"left_at" timestamp,
	"duration_seconds" integer,
	"billable_minutes" integer,
	"open" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "livekit_participant_sessions" ADD CONSTRAINT "livekit_participant_sessions_session_room_id_session_rooms_id_fk" FOREIGN KEY ("session_room_id") REFERENCES "public"."session_rooms"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "livekit_participant_sessions" ADD CONSTRAINT "livekit_participant_sessions_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "livekit_participant_sessions" ADD CONSTRAINT "livekit_participant_sessions_enp_user_id_users_id_fk" FOREIGN KEY ("enp_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "livekit_participant_sessions" ADD CONSTRAINT "livekit_participant_sessions_participant_user_id_users_id_fk" FOREIGN KEY ("participant_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "livekit_participant_sessions_enp_joined_idx" ON "livekit_participant_sessions" USING btree ("enp_user_id","joined_at");
--> statement-breakpoint
CREATE INDEX "livekit_participant_sessions_appointment_idx" ON "livekit_participant_sessions" USING btree ("appointment_id");
--> statement-breakpoint
CREATE INDEX "livekit_participant_sessions_room_open_idx" ON "livekit_participant_sessions" USING btree ("session_room_id","open");
--> statement-breakpoint
CREATE UNIQUE INDEX "livekit_participant_sessions_room_sid_open_uidx" ON "livekit_participant_sessions" USING btree ("session_room_id","livekit_participant_sid") WHERE "open" = true;
--> statement-breakpoint
CREATE TABLE "livekit_room_usage" (
	"session_room_id" text PRIMARY KEY NOT NULL,
	"appointment_id" text NOT NULL,
	"enp_user_id" text NOT NULL,
	"webrtc_billable_minutes" integer DEFAULT 0 NOT NULL,
	"egress_billable_minutes" integer DEFAULT 0 NOT NULL,
	"estimated_bandwidth_gb" double precision,
	"estimated_cost_usd" double precision DEFAULT 0 NOT NULL,
	"estimated_cost_php" double precision DEFAULT 0 NOT NULL,
	"cost_rates_snapshot" text,
	"finalized_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "livekit_room_usage" ADD CONSTRAINT "livekit_room_usage_session_room_id_session_rooms_id_fk" FOREIGN KEY ("session_room_id") REFERENCES "public"."session_rooms"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "livekit_room_usage" ADD CONSTRAINT "livekit_room_usage_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "livekit_room_usage" ADD CONSTRAINT "livekit_room_usage_enp_user_id_users_id_fk" FOREIGN KEY ("enp_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "livekit_room_usage_enp_finalized_idx" ON "livekit_room_usage" USING btree ("enp_user_id","finalized_at");
--> statement-breakpoint
CREATE INDEX "livekit_room_usage_appointment_idx" ON "livekit_room_usage" USING btree ("appointment_id");
