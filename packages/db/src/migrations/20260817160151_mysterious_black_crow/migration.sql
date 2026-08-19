CREATE TABLE "secretary_enp_assignments" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	"secretary_user_id" text NOT NULL,
	"enp_user_id" text NOT NULL,
	"created_by_user_id" text NOT NULL,
	"deactivated_by_user_id" text,
	"deactivated_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "secretary_enp_assignments_secretary_user_id_idx" ON "secretary_enp_assignments" ("secretary_user_id");--> statement-breakpoint
CREATE INDEX "secretary_enp_assignments_enp_user_id_idx" ON "secretary_enp_assignments" ("enp_user_id");--> statement-breakpoint
CREATE INDEX "secretary_enp_assignments_active_secretary_lookup_idx" ON "secretary_enp_assignments" ("secretary_user_id","enp_user_id") WHERE "deactivated_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "secretary_enp_assignments_active_pair_uidx" ON "secretary_enp_assignments" ("secretary_user_id","enp_user_id") WHERE "deactivated_at" is null;--> statement-breakpoint
ALTER TABLE "secretary_enp_assignments" ADD CONSTRAINT "secretary_enp_assignments_secretary_user_id_users_id_fkey" FOREIGN KEY ("secretary_user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "secretary_enp_assignments" ADD CONSTRAINT "secretary_enp_assignments_enp_user_id_users_id_fkey" FOREIGN KEY ("enp_user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "secretary_enp_assignments" ADD CONSTRAINT "secretary_enp_assignments_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "secretary_enp_assignments" ADD CONSTRAINT "secretary_enp_assignments_deactivated_by_user_id_users_id_fkey" FOREIGN KEY ("deactivated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
