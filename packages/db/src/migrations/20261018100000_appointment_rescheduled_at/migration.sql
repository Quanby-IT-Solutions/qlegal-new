-- When the ENP last moved a booking's signer schedule, so the principal's calendar can mark it Rescheduled.
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "rescheduled_at" timestamp;
