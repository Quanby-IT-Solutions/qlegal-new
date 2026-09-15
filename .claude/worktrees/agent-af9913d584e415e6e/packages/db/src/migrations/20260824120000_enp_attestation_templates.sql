CREATE TABLE "enp_notarial_attestation_templates" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"enp_user_id" text NOT NULL,
	"notarization_type" text NOT NULL,
	"session_mode" text NOT NULL,
	"signing_mode" text NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "enp_notarial_attestation_templates_enp_user_id_users_id_fk"
		FOREIGN KEY ("enp_user_id") REFERENCES "users"("id") ON DELETE cascade
);

CREATE INDEX "enp_notarial_attestation_templates_enp_user_id_idx"
	ON "enp_notarial_attestation_templates" ("enp_user_id");

CREATE UNIQUE INDEX "enp_notarial_attestation_templates_key_uidx"
	ON "enp_notarial_attestation_templates" (
		"enp_user_id",
		"notarization_type",
		"session_mode",
		"signing_mode",
		"role"
	);
