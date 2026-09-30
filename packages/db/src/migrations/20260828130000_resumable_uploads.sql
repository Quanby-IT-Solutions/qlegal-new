-- BEN-5 — resumable upload sessions (FR-DOC-03, NFR-OFF-02).
--
-- `received_bytes` is the server's count, never the client's claim: a client that could
-- assert its own offset could assert one past a gap, and the assembled file would be
-- quietly wrong.
CREATE TABLE "upload_sessions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"filename" text NOT NULL,
	"mime" text NOT NULL,
	"total_bytes" bigint NOT NULL,
	"received_bytes" bigint DEFAULT 0 NOT NULL,
	"temp_path" text NOT NULL,
	"completed_file_object_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "upload_sessions_user_id_users_id_fk"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade
);

CREATE INDEX "upload_sessions_user_idx" ON "upload_sessions" ("user_id");
-- Abandoned fragments are found by age.
CREATE INDEX "upload_sessions_updated_idx" ON "upload_sessions" ("updated_at");
