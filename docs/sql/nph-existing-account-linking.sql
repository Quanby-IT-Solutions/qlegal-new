-- Phase one existing-account linking. Apply once before deploying the backend.
-- No account or credential data is seeded. Existing redirect links retain their access.
BEGIN;
ALTER TABLE integration_user_links
  ADD COLUMN IF NOT EXISTS access_mode text NOT NULL DEFAULT 'notarization',
  ADD COLUMN IF NOT EXISTS external_organization_id text,
  ADD COLUMN IF NOT EXISTS external_user_id text,
  ADD COLUMN IF NOT EXISTS external_user_name text,
  ADD COLUMN IF NOT EXISTS external_user_email text,
  ADD COLUMN IF NOT EXISTS linked_by_external_actor_id text;

-- The old issuer must be deployed with this migration: its upsert now targets
-- the legacy partial index. Pause old backend writers during the deployment.
DROP INDEX IF EXISTS integration_user_links_key_user_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS integration_user_links_legacy_key_user_uidx
  ON integration_user_links(api_key_id, user_id) WHERE source <> 'link_code';
CREATE UNIQUE INDEX IF NOT EXISTS integration_user_links_dms_user_uidx
  ON integration_user_links(api_key_id, external_organization_id, external_user_id)
  WHERE source = 'link_code' AND revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS integration_user_links_dms_nph_uidx
  ON integration_user_links(api_key_id, external_organization_id, user_id)
  WHERE source = 'link_code' AND revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS integration_link_requests (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  api_key_id text NOT NULL REFERENCES integration_api_keys(id) ON DELETE CASCADE,
  external_organization_id text NOT NULL,
  external_user_id text NOT NULL,
  external_user_name text NOT NULL,
  external_user_email text NOT NULL,
  external_actor_id text NOT NULL,
  target_user_id text REFERENCES users(id) ON DELETE SET NULL,
  idempotency_key text NOT NULL,
  input_hash text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  code_hash text,
  code_expires_at timestamp,
  attempts integer NOT NULL DEFAULT 0,
  approved_at timestamp,
  confirmed_at timestamp,
  connection_id text REFERENCES integration_user_links(id) ON DELETE SET NULL,
  confirmation_key text,
  confirmation_code_hash text,
  response_encrypted text,
  response_expires_at timestamp,
  expires_at timestamp NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS integration_link_requests_idempotency_uidx
  ON integration_link_requests(api_key_id, idempotency_key);
CREATE INDEX IF NOT EXISTS integration_link_requests_target_idx ON integration_link_requests(target_user_id);
CREATE INDEX IF NOT EXISTS integration_link_requests_expiry_idx ON integration_link_requests(expires_at);
CREATE TABLE IF NOT EXISTS integration_link_events (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  api_key_id text NOT NULL,
  request_id text,
  connection_id text,
  actor_id text NOT NULL,
  event text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
COMMIT;
