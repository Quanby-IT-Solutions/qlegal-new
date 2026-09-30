-- BEN-3 — per-purpose consent records and data-subject requests (SEC-12, RA 10173).
--
-- One row per purpose, not one flag per user: `users.terms_accepted_at` is a single
-- timestamp covering terms and data-privacy consent together, which is why "view your
-- consents" had nothing granular to show and "withdraw one" had nothing to withdraw.
CREATE TABLE "consent_records" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"purpose" text NOT NULL,
	"notice_version" text NOT NULL,
	"lawful_basis" text DEFAULT 'consent' NOT NULL,
	"agreed_at" timestamp DEFAULT now() NOT NULL,
	-- A timestamp rather than a delete: a consent given and later withdrawn is a different
	-- fact from one never given, and only the first is auditable.
	"withdrawn_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "consent_records_user_id_users_id_fk"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade
);

CREATE UNIQUE INDEX "consent_records_user_purpose_idx"
	ON "consent_records" ("user_id", "purpose");
CREATE INDEX "consent_records_user_idx" ON "consent_records" ("user_id");

-- A reference is the point of the row. "We got it" with nothing to quote is an animation,
-- not a receipt.
CREATE TABLE "data_subject_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"reference" text NOT NULL,
	"status" text DEFAULT 'received' NOT NULL,
	"idempotency_key" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "data_subject_requests_user_id_users_id_fk"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade
);

CREATE UNIQUE INDEX "data_subject_requests_reference_idx"
	ON "data_subject_requests" ("reference");
-- Calling twice records once: a user who taps again on a slow connection should not leave
-- somebody working out whether they meant to file two deletion requests.
CREATE UNIQUE INDEX "data_subject_requests_idempotency_idx"
	ON "data_subject_requests" ("user_id", "idempotency_key");
CREATE INDEX "data_subject_requests_user_idx" ON "data_subject_requests" ("user_id");
