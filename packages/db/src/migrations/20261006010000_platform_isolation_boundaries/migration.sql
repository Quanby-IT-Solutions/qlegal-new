-- Platform isolation boundaries.
-- Additive only: columns stay nullable until staged audits/backfills prove every
-- row can be classified safely.

alter table "appointments"
	add column if not exists "platform_id" text references "platforms"("id") on delete restrict;

create index if not exists "appointments_platform_id_idx"
	on "appointments" ("platform_id");

alter table "document_review_requests"
	add column if not exists "platform_id" text references "platforms"("id") on delete restrict;

create index if not exists "document_review_requests_platform_id_idx"
	on "document_review_requests" ("platform_id");

alter table "quicksign_projects"
	add column if not exists "platform_id" text references "platforms"("id") on delete restrict;

create index if not exists "quicksign_projects_platform_id_idx"
	on "quicksign_projects" ("platform_id");

-- Backfill guidance for a staged repair script, not applied here:
--
-- appointments.platform_id can usually be inferred from:
--   1. appointments.workspace_sub_org_id -> sub_orgs.platform_id
--   2. appointments.client_user_id -> users.platform_id
-- Rows where those disagree must be quarantined before any update.
--
-- document_review_requests.platform_id can usually be inferred from:
--   1. document_review_requests.workspace_sub_org_id -> sub_orgs.platform_id
--   2. document_review_requests.client_user_id -> users.platform_id
--   3. document_review_requests.enp_user_id -> users.platform_id when present
-- Rows where linked parties disagree must be quarantined before any update.
--
-- quicksign_projects.platform_id can usually be inferred from:
--   1. quicksign_projects.appointment_id -> appointments.platform_id after appointment backfill
--   2. quicksign_projects.enp_user_id -> users.platform_id
--   3. quicksign_projects.document_file_object_id -> file_objects.sub_org_id -> sub_orgs.platform_id
-- Rows where linked parents disagree must be quarantined before any update.
