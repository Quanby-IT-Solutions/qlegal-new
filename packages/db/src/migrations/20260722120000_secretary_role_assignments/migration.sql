CREATE TABLE IF NOT EXISTS "secretary_enp_assignments" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"secretary_user_id" text NOT NULL,
	"enp_user_id" text NOT NULL,
	"created_by_user_id" text,
	"deactivated_by_user_id" text,
	"deactivated_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "secretary_enp_assignments_secretary_user_id_users_id_fk"
		FOREIGN KEY ("secretary_user_id") REFERENCES "users"("id") ON DELETE restrict,
	CONSTRAINT "secretary_enp_assignments_enp_user_id_users_id_fk"
		FOREIGN KEY ("enp_user_id") REFERENCES "users"("id") ON DELETE restrict,
	CONSTRAINT "secretary_enp_assignments_created_by_user_id_users_id_fk"
		FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE set null,
	CONSTRAINT "secretary_enp_assignments_deactivated_by_user_id_users_id_fk"
		FOREIGN KEY ("deactivated_by_user_id") REFERENCES "users"("id") ON DELETE set null
);

CREATE INDEX IF NOT EXISTS "secretary_enp_assignments_secretary_user_id_idx"
	ON "secretary_enp_assignments" ("secretary_user_id");
CREATE INDEX IF NOT EXISTS "secretary_enp_assignments_enp_user_id_idx"
	ON "secretary_enp_assignments" ("enp_user_id");
CREATE INDEX IF NOT EXISTS "secretary_enp_assignments_active_idx"
	ON "secretary_enp_assignments" ("secretary_user_id", "deactivated_at");
CREATE UNIQUE INDEX IF NOT EXISTS "secretary_enp_assignments_active_pair_uidx"
	ON "secretary_enp_assignments" ("secretary_user_id", "enp_user_id")
	WHERE "deactivated_at" IS NULL;
