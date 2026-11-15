-- "Save signature for next time" in the qsign ceremony: one saved signature and one
-- saved initials per user. value_ciphertext holds an AES-256-GCM envelope sealed with
-- DATA_ENCRYPTION_KEY, never plaintext. Additive and idempotent.
CREATE TABLE IF NOT EXISTS "user_saved_signatures" (
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"signature_type" text NOT NULL,
	"value_ciphertext" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_saved_signatures_user_id_kind_pk" PRIMARY KEY ("user_id", "kind"),
	CONSTRAINT "user_saved_signatures_kind_chk" CHECK ("kind" IN ('signature', 'initials')),
	CONSTRAINT "user_saved_signatures_signature_type_chk" CHECK ("signature_type" IN ('drawn', 'typed', 'uploaded'))
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "user_saved_signatures"
		ADD CONSTRAINT "user_saved_signatures_user_id_users_id_fk"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
