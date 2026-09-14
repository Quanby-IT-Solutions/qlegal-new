CREATE INDEX IF NOT EXISTS "dm_messages_ticket_id_created_at_idx"
	ON "dm_messages" USING btree ("ticket_id", "created_at");

CREATE INDEX IF NOT EXISTS "audit_events_target_table_target_id_occurred_at_idx"
	ON "audit_events" USING btree ("target_table", "target_id", "occurred_at");
