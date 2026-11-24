-- What each user has already seen in the notification bell, so read marks follow them across devices.
CREATE TABLE IF NOT EXISTS "notification_read_states" (
	"user_id" text PRIMARY KEY NOT NULL,
	"read_all_at" timestamp,
	"read_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "notification_read_states" ADD CONSTRAINT "notification_read_states_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
