-- PMT-1: one succeeded gateway external_id may settle at most one payment intent.
CREATE UNIQUE INDEX IF NOT EXISTS "payment_intents_external_id_uidx"
ON "payment_intents" ("external_id")
WHERE "external_id" IS NOT NULL AND "status" = 'succeeded';
