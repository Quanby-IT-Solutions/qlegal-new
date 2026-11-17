-- Durable certificate queue used by the existing NPH backend scheduler.
CREATE TABLE IF NOT EXISTS partner_document_certificate_returns (
 delivery_id text PRIMARY KEY REFERENCES partner_document_returns(id) ON DELETE RESTRICT,
 project_id text NOT NULL REFERENCES quicksign_projects(id) ON DELETE RESTRICT,
 status text NOT NULL DEFAULT 'pending',
 snapshot_key text,
 checksum_sha256 text,
 byte_size integer,
 attempts integer NOT NULL DEFAULT 0,
 next_attempt_at timestamptz DEFAULT now(),
 lease_token text,
 lease_expires_at timestamptz,
 last_error text,
 receipt jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS partner_certificate_returns_due_idx
 ON partner_document_certificate_returns(status,next_attempt_at);
