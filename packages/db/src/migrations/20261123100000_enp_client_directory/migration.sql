-- Independent ENP invite QR: clients who join are added to the ENP's personal directory.
CREATE TABLE IF NOT EXISTS "enp_client_directory" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"enp_user_id" text NOT NULL,
	"client_user_id" text NOT NULL,
	"joined_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_client_directory" ADD CONSTRAINT "enp_client_directory_enp_user_id_users_id_fkey" FOREIGN KEY ("enp_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "enp_client_directory" ADD CONSTRAINT "enp_client_directory_client_user_id_users_id_fkey" FOREIGN KEY ("client_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "enp_client_directory_enp_client_uidx" ON "enp_client_directory" ("enp_user_id", "client_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enp_client_directory_enp_user_id_idx" ON "enp_client_directory" ("enp_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enp_client_directory_client_user_id_idx" ON "enp_client_directory" ("client_user_id");
