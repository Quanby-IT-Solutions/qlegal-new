-- IEN document-review queues may attach multiple quicksign projects to one appointment.
ALTER TABLE "quicksign_projects" DROP CONSTRAINT IF EXISTS "quicksign_projects_appointment_id_key";--> statement-breakpoint
ALTER TABLE "quicksign_projects" DROP CONSTRAINT IF EXISTS "quicksign_projects_appointment_id_unique";
