ALTER TABLE "tickets"
	ADD COLUMN IF NOT EXISTS "category" text NOT NULL DEFAULT 'other';

ALTER TABLE "dm_messages"
	ADD COLUMN IF NOT EXISTS "ticket_id" integer REFERENCES "public"."tickets"("id") ON DELETE set null;
