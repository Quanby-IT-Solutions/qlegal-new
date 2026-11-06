-- Repair approved IEN review requests whose QuickSign project was cancelled before
-- cancellation also closed the review (they kept showing "Open IEN session").
UPDATE "document_review_requests" r
SET "status" = 'cancelled',
    "active_quicksign_project_id" = NULL,
    "updated_at" = now()
FROM "quicksign_projects" p
WHERE r."active_quicksign_project_id" = p."id"
  AND p."status" = 'cancelled'
  AND r."status" = 'approved'
  AND r."approved_path" = 'quicksign';

UPDATE "document_review_requests" r
SET "status" = 'cancelled',
    "active_quicksign_project_id" = NULL,
    "updated_at" = now()
FROM "appointments" a
WHERE a."id" = COALESCE(r."approved_appointment_id", r."quote_appointment_id")
  AND a."status" = 'cancelled'
  AND r."status" = 'approved'
  AND r."approved_path" = 'quicksign'
  AND r."session_mode" = 'in_person';
