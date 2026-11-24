CREATE TABLE IF NOT EXISTS "meeting_extension_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"appointment_id" text NOT NULL,
	"session_room_id" text NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"requested_by_user_id" text NOT NULL,
	"requested_at" timestamp NOT NULL,
	"approved_by_user_id" text,
	"approved_at" timestamp,
	"closed_by_user_id" text,
	"closed_at" timestamp,
	"terminal_outcome" text,
	"opened_at_block" integer,
	"reason" text,
	"client_php" integer DEFAULT 0 NOT NULL,
	"qredits" integer DEFAULT 0 NOT NULL,
	"idempotency_key" text NOT NULL,
	"block_number" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "meeting_extension_requests_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE cascade,
	CONSTRAINT "meeting_extension_requests_session_room_id_session_rooms_id_fk" FOREIGN KEY ("session_room_id") REFERENCES "session_rooms"("id") ON DELETE cascade,
	CONSTRAINT "meeting_extension_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE restrict,
	CONSTRAINT "meeting_extension_requests_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE restrict,
	CONSTRAINT "meeting_extension_requests_closed_by_user_id_users_id_fk" FOREIGN KEY ("closed_by_user_id") REFERENCES "users"("id") ON DELETE restrict,
	CONSTRAINT "meeting_extension_requests_kind_chk" CHECK ("kind" IN ('client_request', 'enp_fault', 'enp_client_pays')),
	CONSTRAINT "meeting_extension_requests_status_chk" CHECK ("status" IN ('pending', 'approved', 'rejected', 'granted', 'session_ended')),
	CONSTRAINT "meeting_extension_requests_terminal_chk" CHECK (
		"terminal_outcome" IS NULL OR "terminal_outcome" IN ('rejected', 'session_ended', 'granted')
	),
	CONSTRAINT "meeting_extension_requests_fault_shape_chk" CHECK (
		"kind" <> 'enp_fault'
		OR (
			"status" = 'granted'
			AND "client_php" = 0
			AND "qredits" = 1
			AND "reason" IS NOT NULL
			AND length(trim("reason")) > 0
		)
	),
	CONSTRAINT "meeting_extension_requests_pending_shape_chk" CHECK (
		"kind" <> 'client_request'
		OR "status" <> 'pending'
		OR ("client_php" = 0 AND "qredits" = 0)
	)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "meeting_extension_events" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"request_id" text NOT NULL,
	"appointment_id" text NOT NULL,
	"event_type" text NOT NULL,
	"actor_user_id" text NOT NULL,
	"client_php" integer DEFAULT 0 NOT NULL,
	"qredits" integer DEFAULT 0 NOT NULL,
	"block_number" integer,
	"reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "meeting_extension_events_request_id_meeting_extension_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "meeting_extension_requests"("id") ON DELETE restrict,
	CONSTRAINT "meeting_extension_events_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE cascade,
	CONSTRAINT "meeting_extension_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE restrict,
	CONSTRAINT "meeting_extension_events_type_chk" CHECK (
		"event_type" IN ('requested', 'approved', 'rejected', 'granted', 'session_ended')
	)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "meeting_extension_requests_idempotency_uidx" ON "meeting_extension_requests" USING btree ("appointment_id", "idempotency_key");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "meeting_extension_requests_one_open_uidx" ON "meeting_extension_requests" USING btree ("appointment_id") WHERE "kind" = 'client_request' AND "status" IN ('pending', 'approved');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "meeting_extension_requests_appointment_idx" ON "meeting_extension_requests" USING btree ("appointment_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "meeting_extension_events_request_idx" ON "meeting_extension_events" USING btree ("request_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "meeting_extension_events_appointment_idx" ON "meeting_extension_events" USING btree ("appointment_id", "created_at");
