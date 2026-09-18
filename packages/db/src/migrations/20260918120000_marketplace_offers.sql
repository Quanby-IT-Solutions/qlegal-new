-- Schema delta for the dev merge (196d6d56) — marketplace offers.
--
-- WHY THIS FILE AND NOT `drizzle-kit push`
--
-- `push` diffs the whole schema against whatever DATABASE_URL points at and will happily
-- DROP anything the target has that the schema does not — which is how this project has
-- previously lost mobile-branch tables to a push aimed at the wrong database. This script
-- is the same delta expressed additively: every statement is IF NOT EXISTS, there is no
-- DROP, no ALTER of an existing column, and no data written. Running it twice changes
-- nothing the second time.
--
-- WHAT THE MERGE ACTUALLY CHANGED
--
-- Comparing packages/db/src/schema.ts at 196d6d56^1 (mobile, pre-merge) against the merged
-- tree, exactly one line was removed, and it was a TypeScript `$type<>()` annotation with
-- no database meaning. Everything else is new. The other diff hunks — `wallet_topup`,
-- `"wallet"`, `"top_up"`, `"upload_limit_purchase"` — only widen `$type<>()` unions on
-- columns that are already `text` in Postgres, so they need no migration.
--
-- Two real changes remain, both additive:
--   1. document_review_requests.offers_open_until (+ index)
--   2. document_review_offers (new table, + 3 indexes)
--
-- HOW TO RUN
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
--     -f packages/db/scripts/sql/2026-09-18-dev-merge-marketplace-offers.sql
--
-- Check first that DATABASE_URL is the staging database for THIS deployment. The whole
-- point of this file is that pointing it somewhere unexpected is survivable — it can only
-- add — but the right target is still worth confirming.

BEGIN;

-- 1. The open-pool marketplace window on existing review requests.
--    Nullable and with no default, so every existing row keeps a NULL and no row is
--    rewritten. `extendExpiredMarketplaceWindows` treats NULL as "no window", which is the
--    same thing these rows meant before the column existed.
ALTER TABLE document_review_requests
	ADD COLUMN IF NOT EXISTS offers_open_until timestamp;

CREATE INDEX IF NOT EXISTS document_review_requests_offers_open_until_idx
	ON document_review_requests (offers_open_until);

-- 2. Competing ENP quotes on an open-pool upload.
--    New table, so there is nothing to preserve. FKs match the schema: cascade from the
--    request (an offer has no meaning without it), restrict on the ENP (a user with live
--    offers should not be deletable out from under them).
CREATE TABLE IF NOT EXISTS document_review_offers (
	id text PRIMARY KEY DEFAULT (gen_random_uuid()::text),
	review_request_id text NOT NULL
		REFERENCES document_review_requests (id) ON DELETE CASCADE,
	enp_user_id text NOT NULL
		REFERENCES users (id) ON DELETE RESTRICT,
	status text NOT NULL DEFAULT 'active',
	quote_notes text,
	quote_proposed_slots jsonb NOT NULL DEFAULT '[]'::jsonb,
	quote_duration_minutes integer,
	quote_fee_php integer,
	enp_recording_requested boolean NOT NULL DEFAULT false,
	total_php integer NOT NULL DEFAULT 0,
	payload_json jsonb NOT NULL,
	created_at timestamp NOT NULL DEFAULT now(),
	updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS document_review_offers_review_request_id_idx
	ON document_review_offers (review_request_id);

CREATE INDEX IF NOT EXISTS document_review_offers_enp_user_id_idx
	ON document_review_offers (enp_user_id);

-- Partial unique index: one active offer per ENP per request. Withdrawn and accepted rows
-- are left free to accumulate, which is why the predicate is here rather than a plain
-- UNIQUE constraint.
CREATE UNIQUE INDEX IF NOT EXISTS document_review_offers_review_enp_active_uidx
	ON document_review_offers (review_request_id, enp_user_id)
	WHERE status = 'active';

COMMIT;
