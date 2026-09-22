ALTER TABLE "appointments"
ADD COLUMN IF NOT EXISTS "client_recording_requested" boolean NOT NULL DEFAULT false;

ALTER TABLE "appointments"
ADD COLUMN IF NOT EXISTS "enp_recording_requested" boolean NOT NULL DEFAULT false;

ALTER TABLE "document_review_requests"
ADD COLUMN IF NOT EXISTS "client_recording_requested" boolean NOT NULL DEFAULT false;

ALTER TABLE "document_review_requests"
ADD COLUMN IF NOT EXISTS "enp_recording_requested" boolean NOT NULL DEFAULT false;
