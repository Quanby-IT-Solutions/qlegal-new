ALTER TABLE integration_user_links ADD COLUMN IF NOT EXISTS document_upload_allowed boolean NOT NULL DEFAULT false;
ALTER TABLE partner_document_handoffs ADD COLUMN IF NOT EXISTS rms_details jsonb;
ALTER TABLE partner_document_handoffs ADD COLUMN IF NOT EXISTS rms_status text;
ALTER TABLE partner_document_handoffs ADD COLUMN IF NOT EXISTS rms_sequence integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS partner_document_status_events(id text PRIMARY KEY,handoff_id text NOT NULL REFERENCES partner_document_handoffs(id) ON DELETE CASCADE,sequence integer NOT NULL,payload jsonb NOT NULL,status text NOT NULL DEFAULT 'pending',attempts integer NOT NULL DEFAULT 0,next_attempt_at timestamp NOT NULL DEFAULT now(),created_at timestamp NOT NULL DEFAULT now(),delivered_at timestamp);
CREATE UNIQUE INDEX IF NOT EXISTS partner_document_status_sequence_uidx ON partner_document_status_events(handoff_id,sequence);
CREATE INDEX IF NOT EXISTS partner_document_status_due_idx ON partner_document_status_events(status,next_attempt_at);

CREATE UNIQUE INDEX IF NOT EXISTS partner_rms_submission_uidx ON partner_document_handoffs(api_key_id,(rms_details->>'externalOrganizationId'),(rms_details->>'dmsSubmissionId')) WHERE rms_details IS NOT NULL;

-- Account-bound RMS handoffs stay bound even when older application instances use this database.
CREATE OR REPLACE FUNCTION qlegal_guard_rms_handoff_owner() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF OLD.rms_details IS NOT NULL OR OLD.staged_s3_key LIKE '%/rms/%' THEN
  IF NEW.rms_details IS DISTINCT FROM OLD.rms_details THEN RAISE EXCEPTION 'RMS submission identity is immutable' USING ERRCODE='42501'; END IF;
  IF NEW.claimed_by_user_id IS NULL AND OLD.claimed_by_user_id IS NOT NULL THEN
   NEW.token_hash := md5(random()::text || clock_timestamp()::text || OLD.id) || md5(random()::text || OLD.id);
  ELSIF NEW.claimed_by_user_id IS DISTINCT FROM OLD.claimed_by_user_id THEN
   IF OLD.claimed_by_user_id IS NOT NULL OR NEW.claimed_by_user_id IS DISTINCT FROM (OLD.rms_details->>'nphUserId') THEN
    RAISE EXCEPTION 'RMS handoff cannot be claimed by another account' USING ERRCODE='42501'; END IF;
  END IF;
 END IF; RETURN NEW; END $$;
DROP TRIGGER IF EXISTS partner_rms_owner_guard ON partner_document_handoffs;
CREATE TRIGGER partner_rms_owner_guard BEFORE UPDATE ON partner_document_handoffs FOR EACH ROW EXECUTE FUNCTION qlegal_guard_rms_handoff_owner();
