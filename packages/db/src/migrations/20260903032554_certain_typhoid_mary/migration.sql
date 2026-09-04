CREATE TABLE "appointment_reassignment_proposals" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"appointment_id" text NOT NULL,
	"original_enp_user_id" text NOT NULL,
	"proposed_enp_user_id" text NOT NULL,
	"requested_by_user_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"secretary_note" text,
	"client_decision_reason" text,
	"accepted_replacement_appointment_id" text,
	"decided_by_user_id" text,
	"decided_at" timestamp,
	"expires_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "appointment_reassignment_proposals_appointment_idx" ON "appointment_reassignment_proposals" ("appointment_id");--> statement-breakpoint
CREATE INDEX "appointment_reassignment_proposals_original_enp_idx" ON "appointment_reassignment_proposals" ("original_enp_user_id");--> statement-breakpoint
CREATE INDEX "appointment_reassignment_proposals_proposed_enp_idx" ON "appointment_reassignment_proposals" ("proposed_enp_user_id");--> statement-breakpoint
CREATE INDEX "appointment_reassignment_proposals_requested_by_idx" ON "appointment_reassignment_proposals" ("requested_by_user_id");--> statement-breakpoint
CREATE INDEX "appointment_reassignment_proposals_status_idx" ON "appointment_reassignment_proposals" ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "appointment_reassignment_proposals_pending_appointment_uidx" ON "appointment_reassignment_proposals" ("appointment_id") WHERE "status" = 'pending';--> statement-breakpoint
ALTER TABLE "appointment_reassignment_proposals" ADD CONSTRAINT "appointment_reassignment_proposals_9hvIaKhc3ASZ_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "appointment_reassignment_proposals" ADD CONSTRAINT "appointment_reassignment_proposals_4rZxQvxMoEfd_fkey" FOREIGN KEY ("original_enp_user_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "appointment_reassignment_proposals" ADD CONSTRAINT "appointment_reassignment_proposals_xF9a0tP8FnJg_fkey" FOREIGN KEY ("proposed_enp_user_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "appointment_reassignment_proposals" ADD CONSTRAINT "appointment_reassignment_proposals_INTbqL0WnOzS_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "appointment_reassignment_proposals" ADD CONSTRAINT "appointment_reassignment_proposals_GuAeRt5GgWd2_fkey" FOREIGN KEY ("accepted_replacement_appointment_id") REFERENCES "appointments"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "appointment_reassignment_proposals" ADD CONSTRAINT "appointment_reassignment_proposals_ie829zRUdHSc_fkey" FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;