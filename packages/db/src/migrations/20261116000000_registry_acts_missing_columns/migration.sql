-- QUA-695: registry_acts columns the live schema selects that no earlier migration SQL
-- created. entry_number, completion_status, incomplete_reason and
-- incomplete_circumstances have been in drizzle snapshots since
-- 20260610051813_flimsy_triton. The void-request columns, their user FK and
-- registry_acts_void_requested_at_idx were never migrated.
-- Additive and idempotent. void_requested_at stays nullable with no default
-- and no backfill. created_at and updated_at are not touched.

ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "entry_number" text;
--> statement-breakpoint

ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "completion_status" text;
--> statement-breakpoint

ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "incomplete_reason" text;
--> statement-breakpoint

ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "incomplete_circumstances" text;
--> statement-breakpoint

ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "void_request_reason" text;
--> statement-breakpoint

ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "void_requested_at" timestamp;
--> statement-breakpoint

ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "void_requested_by_user_id" text;
--> statement-breakpoint

ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "void_reason" text;
--> statement-breakpoint

UPDATE "registry_acts"
SET "completion_status" = 'completed'
WHERE "completion_status" IS NULL;
--> statement-breakpoint

ALTER TABLE "registry_acts" ALTER COLUMN "completion_status" SET DEFAULT 'completed';
--> statement-breakpoint

ALTER TABLE "registry_acts" ALTER COLUMN "completion_status" SET NOT NULL;
--> statement-breakpoint

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1
		FROM pg_constraint AS constraint_row
		JOIN pg_class AS registry_table ON registry_table.oid = constraint_row.conrelid
		JOIN pg_namespace AS registry_namespace ON registry_namespace.oid = registry_table.relnamespace
		JOIN pg_class AS users_table ON users_table.oid = constraint_row.confrelid
		JOIN pg_namespace AS users_namespace ON users_namespace.oid = users_table.relnamespace
		JOIN pg_attribute AS registry_column
			ON registry_column.attrelid = constraint_row.conrelid
			AND registry_column.attnum = ANY (constraint_row.conkey)
		JOIN pg_attribute AS users_column
			ON users_column.attrelid = constraint_row.confrelid
			AND users_column.attnum = ANY (constraint_row.confkey)
		WHERE constraint_row.contype = 'f'
			AND registry_namespace.nspname = 'public'
			AND registry_table.relname = 'registry_acts'
			AND registry_column.attname = 'void_requested_by_user_id'
			AND users_namespace.nspname = 'public'
			AND users_table.relname = 'users'
			AND users_column.attname = 'id'
	) THEN
		ALTER TABLE "registry_acts"
			ADD CONSTRAINT "registry_acts_void_requested_by_user_id_users_id_fkey"
			FOREIGN KEY ("void_requested_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
	END IF;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "registry_acts_entry_number_idx"
	ON "registry_acts" USING btree ("entry_number");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "registry_acts_completion_status_idx"
	ON "registry_acts" USING btree ("completion_status");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "registry_acts_void_requested_at_idx"
	ON "registry_acts" USING btree ("void_requested_at");
