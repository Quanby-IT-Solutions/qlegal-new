-- One-approval-per-ENP history for open-pool document review uploads.
CREATE TABLE IF NOT EXISTS "document_review_enp_approvals" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"review_request_id" text NOT NULL,
	"enp_user_id" text NOT NULL,
	"approved_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
	ALTER TABLE "document_review_enp_approvals"
		ADD CONSTRAINT "document_review_enp_approvals_review_request_id_document_review_requests_id_fk"
		FOREIGN KEY ("review_request_id") REFERENCES "public"."document_review_requests"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
	ALTER TABLE "document_review_enp_approvals"
		ADD CONSTRAINT "document_review_enp_approvals_enp_user_id_users_id_fk"
		FOREIGN KEY ("enp_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "document_review_enp_approvals_review_enp_uidx"
	ON "document_review_enp_approvals" ("review_request_id", "enp_user_id");

CREATE INDEX IF NOT EXISTS "document_review_enp_approvals_enp_user_id_idx"
	ON "document_review_enp_approvals" ("enp_user_id");

CREATE INDEX IF NOT EXISTS "document_review_enp_approvals_review_request_id_idx"
	ON "document_review_enp_approvals" ("review_request_id");
