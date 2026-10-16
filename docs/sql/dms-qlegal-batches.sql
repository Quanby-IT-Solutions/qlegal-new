-- Run ONCE in the DMS database, not in the QLegal database.
-- Requires the existing DMS notarization, delegated-connection, record-version and RLS migrations.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
CREATE TABLE notarization_batches (
 id uuid PRIMARY KEY,
 record_id text NOT NULL REFERENCES records(id) ON DELETE CASCADE,
 requested_by_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 qlegal_user_id text NOT NULL,
 submission_hash text NOT NULL,
 note text NOT NULL DEFAULT '',
 session_mode text NOT NULL DEFAULT 'remote',
 qlegal_review_id text CONSTRAINT notarization_batches_qlegal_review_id_unique UNIQUE,
 created_at timestamp NOT NULL DEFAULT now(),
 updated_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX notarization_batches_identity_uidx ON notarization_batches(id,record_id,requested_by_id,qlegal_user_id);
ALTER TABLE notarization_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE notarization_batches FORCE ROW LEVEL SECURITY;
CREATE POLICY notarization_batches_read ON notarization_batches FOR SELECT USING (
 rmis_can_read_record(record_id) OR rmis_is_worker_for('qlegal') OR rmis_is_worker_for('backup')
);
CREATE POLICY notarization_batches_insert ON notarization_batches FOR INSERT WITH CHECK (
 requested_by_id=rmis_current_user_id() AND rmis_can_read_record(record_id)
 AND rmis_can_version_record(record_id) AND rmis_actor_has_permission('notarizations:create')
 AND qlegal_review_id IS NULL
 AND EXISTS(SELECT 1 FROM qlegal_accounts a WHERE a.user_id=requested_by_id AND a.qlegal_user_id=notarization_batches.qlegal_user_id)
);
CREATE POLICY notarization_batches_worker ON notarization_batches FOR UPDATE
 USING(rmis_is_worker_for('qlegal')) WITH CHECK(rmis_is_worker_for('qlegal'));

ALTER TABLE notarization_requests
 ADD COLUMN batch_id uuid REFERENCES notarization_batches(id) ON DELETE RESTRICT,
 ADD COLUMN submitted_current_uid text REFERENCES scanned_documents(uid) ON DELETE RESTRICT,
 ADD COLUMN qlegal_metadata jsonb,
 ADD COLUMN promotion_status text,
 ADD CONSTRAINT notarization_requests_batch_identity_fk FOREIGN KEY(batch_id,record_id,requested_by_id,qlegal_user_id)
 REFERENCES notarization_batches(id,record_id,requested_by_id,qlegal_user_id),
 ADD CONSTRAINT notarization_requests_promotion_check CHECK (
   batch_id IS NULL OR (submitted_current_uid IS NOT NULL AND promotion_status IS NOT NULL AND promotion_status IN ('pending','promoted','conflict'))
 );
ALTER TABLE notarization_requests DROP CONSTRAINT IF EXISTS notarization_requests_qlegal_record_id_unique;
CREATE UNIQUE INDEX notarization_requests_legacy_review_uidx ON notarization_requests(qlegal_record_id) WHERE batch_id IS NULL;
CREATE UNIQUE INDEX notarization_requests_batch_document_uidx ON notarization_requests(batch_id,document_id);

ALTER TABLE record_source_versions
 ADD COLUMN origin text,
 ADD COLUMN notarization_request_id text CONSTRAINT record_source_versions_notarization_request_id_unique UNIQUE REFERENCES notarization_requests(id) ON DELETE RESTRICT,
 ADD COLUMN submitted_source jsonb,
 ADD COLUMN checksum_sha256 text;
-- Preserve historical PDFs and current pointers; do not promote historical copies.
UPDATE record_source_versions SET origin=CASE WHEN version_number=1 THEN 'original' ELSE 'manual' END WHERE origin IS NULL;

-- Cleanup may inspect only artifacts belonging to records with a stored batch.
CREATE POLICY scanned_documents_qlegal_batch_read ON scanned_documents FOR SELECT USING (
 rmis_is_worker_for('qlegal') AND EXISTS (
  SELECT 1 FROM notarization_requests n WHERE n.record_id=scanned_documents.record_id AND n.batch_id IS NOT NULL
 )
);

DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='rmis_runtime') THEN
  GRANT SELECT,INSERT ON notarization_batches TO rmis_runtime;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='rmis_worker') THEN
  GRANT SELECT,UPDATE ON notarization_batches TO rmis_worker;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='rmis_policy_owner') THEN
  GRANT SELECT ON notarization_batches TO rmis_policy_owner;
 END IF;
END $$;

COMMIT;
