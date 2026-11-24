-- Upload and lobby location lookups read "the newest event of one type for one user inside a TTL"
-- (actor_user_id = ? AND event_type = ? AND occurred_at >= ? ORDER BY occurred_at DESC LIMIT n).
-- Only single-column indexes existed, so the planner had to filter every event of the user.
-- Additive and idempotent (expand step): safe for blue and green.

CREATE INDEX IF NOT EXISTS "audit_events_actor_user_id_event_type_occurred_at_idx"
	ON "audit_events" USING btree ("actor_user_id", "event_type", "occurred_at");
