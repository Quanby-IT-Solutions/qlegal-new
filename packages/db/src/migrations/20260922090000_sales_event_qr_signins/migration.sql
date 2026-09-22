CREATE TABLE IF NOT EXISTS "sales_events" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"location" text,
	"starts_at" timestamp,
	"ends_at" timestamp,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_by_user_id" text NOT NULL,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "sales_event_qr_codes" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"event_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"created_by_user_id" text NOT NULL,
	"revoked_at" timestamp,
	"expires_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "sales_event_sign_ins" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"event_id" text NOT NULL,
	"qr_code_id" text NOT NULL,
	"user_id" text NOT NULL,
	"first_signed_in_at" timestamp DEFAULT now() NOT NULL,
	"last_seen_at" timestamp DEFAULT now() NOT NULL,
	"scan_count" integer DEFAULT 1 NOT NULL,
	"first_ip_address" text,
	"last_ip_address" text,
	"first_user_agent" text,
	"last_user_agent" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
	ALTER TABLE "sales_events"
		ADD CONSTRAINT "sales_events_created_by_user_id_users_id_fk"
		FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
	ALTER TABLE "sales_events"
		ADD CONSTRAINT "sales_events_updated_by_user_id_users_id_fk"
		FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
	ALTER TABLE "sales_event_qr_codes"
		ADD CONSTRAINT "sales_event_qr_codes_event_id_sales_events_id_fk"
		FOREIGN KEY ("event_id") REFERENCES "public"."sales_events"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
	ALTER TABLE "sales_event_qr_codes"
		ADD CONSTRAINT "sales_event_qr_codes_created_by_user_id_users_id_fk"
		FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
	ALTER TABLE "sales_event_sign_ins"
		ADD CONSTRAINT "sales_event_sign_ins_event_id_sales_events_id_fk"
		FOREIGN KEY ("event_id") REFERENCES "public"."sales_events"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
	ALTER TABLE "sales_event_sign_ins"
		ADD CONSTRAINT "sales_event_sign_ins_qr_code_id_sales_event_qr_codes_id_fk"
		FOREIGN KEY ("qr_code_id") REFERENCES "public"."sales_event_qr_codes"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
	ALTER TABLE "sales_event_sign_ins"
		ADD CONSTRAINT "sales_event_sign_ins_user_id_users_id_fk"
		FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "sales_events_status_idx"
	ON "sales_events" ("status");
CREATE INDEX IF NOT EXISTS "sales_events_created_by_user_id_idx"
	ON "sales_events" ("created_by_user_id");
CREATE INDEX IF NOT EXISTS "sales_events_starts_at_idx"
	ON "sales_events" ("starts_at");
CREATE INDEX IF NOT EXISTS "sales_events_created_at_idx"
	ON "sales_events" ("created_at");
CREATE UNIQUE INDEX IF NOT EXISTS "sales_event_qr_codes_token_hash_uidx"
	ON "sales_event_qr_codes" ("token_hash");
CREATE INDEX IF NOT EXISTS "sales_event_qr_codes_event_id_idx"
	ON "sales_event_qr_codes" ("event_id");
CREATE INDEX IF NOT EXISTS "sales_event_qr_codes_expires_at_idx"
	ON "sales_event_qr_codes" ("expires_at");
CREATE UNIQUE INDEX IF NOT EXISTS "sales_event_qr_codes_one_active_uidx"
	ON "sales_event_qr_codes" ("event_id")
	WHERE "revoked_at" IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "sales_event_sign_ins_event_user_uidx"
	ON "sales_event_sign_ins" ("event_id", "user_id");
CREATE INDEX IF NOT EXISTS "sales_event_sign_ins_event_id_idx"
	ON "sales_event_sign_ins" ("event_id");
CREATE INDEX IF NOT EXISTS "sales_event_sign_ins_user_id_idx"
	ON "sales_event_sign_ins" ("user_id");
CREATE INDEX IF NOT EXISTS "sales_event_sign_ins_first_signed_in_at_idx"
	ON "sales_event_sign_ins" ("first_signed_in_at");
