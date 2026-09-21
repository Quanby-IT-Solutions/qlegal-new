ALTER TABLE "tickets" ADD COLUMN "first_viewed_at" timestamp;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "first_viewed_by_user_id" text;--> statement-breakpoint
CREATE INDEX "tickets_author_created_at_idx" ON "tickets" ("author_id","created_at");--> statement-breakpoint
CREATE INDEX "tickets_status_created_at_idx" ON "tickets" ("status","created_at");--> statement-breakpoint
CREATE INDEX "tickets_first_viewed_at_idx" ON "tickets" ("first_viewed_at");--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_first_viewed_by_user_id_users_id_fkey" FOREIGN KEY ("first_viewed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
