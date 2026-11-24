CREATE TABLE IF NOT EXISTS "enp_monthly_notarial_book_submissions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"enp_user_id" text NOT NULL,
	"book_year_key" text NOT NULL,
	"entry_count" integer DEFAULT 0 NOT NULL,
	"emailed_at" timestamp,
	"scp_status" text,
	"scp_submitted_at" timestamp,
	"scp_message" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "enp_monthly_notarial_book_submissions_enp_user_id_users_id_fkey" FOREIGN KEY ("enp_user_id") REFERENCES "users"("id") ON DELETE CASCADE
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "enp_monthly_notarial_book_submissions_enp_book_uidx" ON "enp_monthly_notarial_book_submissions" ("enp_user_id","book_year_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enp_monthly_notarial_book_submissions_book_idx" ON "enp_monthly_notarial_book_submissions" ("book_year_key");
