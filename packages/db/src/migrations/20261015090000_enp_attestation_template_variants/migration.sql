ALTER TABLE "enp_notarial_attestation_templates"
	ADD COLUMN IF NOT EXISTS "signer_count" text NOT NULL DEFAULT 'individual',
	ADD COLUMN IF NOT EXISTS "principal_capacity" text NOT NULL DEFAULT 'individual';

DROP INDEX IF EXISTS "enp_notarial_attestation_templates_key_uidx";

CREATE UNIQUE INDEX "enp_notarial_attestation_templates_key_uidx"
	ON "enp_notarial_attestation_templates" (
		"enp_user_id",
		"notarization_type",
		"session_mode",
		"signing_mode",
		"role",
		"signer_count",
		"principal_capacity"
	);
