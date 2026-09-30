-- Once-per-calendar-day HyperVerge liveness for ENP / client profiles (Asia/Manila date).
-- Guests continue to use appointment-scoped `liveness_validations`.

CREATE TABLE IF NOT EXISTS "daily_liveness_validations" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"valid_for_date" text NOT NULL,
	"transaction_id" text NOT NULL,
	"attempt_number" integer DEFAULT 1 NOT NULL,
	"status" text NOT NULL,
	"error_message" text,
	"decision_json" jsonb,
	"raw_result_json" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "daily_liveness_validations_transaction_id_unique" UNIQUE ("transaction_id")
);

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'daily_liveness_validations_user_id_users_id_fk'
	) THEN
		ALTER TABLE "daily_liveness_validations"
		ADD CONSTRAINT "daily_liveness_validations_user_id_users_id_fk"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
	END IF;
END $$;

CREATE INDEX IF NOT EXISTS "daily_liveness_validations_user_id_idx"
ON "daily_liveness_validations" USING btree ("user_id");

CREATE INDEX IF NOT EXISTS "daily_liveness_validations_user_date_idx"
ON "daily_liveness_validations" USING btree ("user_id", "valid_for_date");
