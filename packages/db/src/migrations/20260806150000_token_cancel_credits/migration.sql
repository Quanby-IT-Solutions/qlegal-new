ALTER TABLE "client_token_ledger"
	ADD COLUMN "credit_value_php" integer,
	ADD COLUMN "remaining_value_php" integer,
	ADD COLUMN "source_ledger_id" text;

ALTER TABLE "client_token_ledger"
	ADD CONSTRAINT "client_token_ledger_source_ledger_id_client_token_ledger_id_fk"
	FOREIGN KEY ("source_ledger_id") REFERENCES "public"."client_token_ledger"("id")
	ON DELETE set null ON UPDATE no action;

DROP INDEX IF EXISTS "client_token_ledger_appt_user_type_uidx";

CREATE UNIQUE INDEX "client_token_ledger_appt_user_type_uidx"
	ON "client_token_ledger" USING btree ("appointment_id", "user_id", "entry_type")
	WHERE "client_token_ledger"."appointment_id" is not null
		and "client_token_ledger"."entry_type" in ('session_fee', 'session_liveness', 'session_documents', 'session_livekit');

CREATE INDEX "client_token_ledger_remaining_value_idx"
	ON "client_token_ledger" USING btree ("user_id", "entry_type", "created_at");

INSERT INTO "client_token_ledger" (
	"id",
	"user_id",
	"amount_tokens",
	"balance_after_tokens",
	"entry_type",
	"payment_intent_id",
	"appointment_id",
	"credit_value_php",
	"remaining_value_php",
	"metadata",
	"created_at"
)
SELECT
	gen_random_uuid()::text,
	l."user_id",
	0,
	COALESCE(tw."available_tokens", 0),
	'cancel_credit_migration',
	l."payment_intent_id",
	l."appointment_id",
	COALESCE(l."remaining_php", ABS(l."amount_php")),
	COALESCE(l."remaining_php", ABS(l."amount_php")),
	jsonb_build_object(
		'migratedFromWalletLedgerId', l."id",
		'legacyEntryType', l."entry_type",
		'migratedAmountPhp', COALESCE(l."remaining_php", ABS(l."amount_php")),
		'displayTokens', ROUND((COALESCE(l."remaining_php", ABS(l."amount_php"))::numeric / 30), 2)
	),
	l."created_at"
FROM "client_wallet_ledger" l
LEFT JOIN "client_token_wallets" tw ON tw."user_id" = l."user_id"
WHERE l."entry_type" in ('cancel_credit', 'migration')
	AND COALESCE(l."remaining_php", 0) > 0
	AND NOT EXISTS (
		SELECT 1
		FROM "client_token_ledger" t
		WHERE t."entry_type" in ('cancel_credit', 'cancel_credit_migration')
			AND (
				(t."payment_intent_id" is not null AND t."payment_intent_id" = l."payment_intent_id")
				OR (
					t."metadata" is not null
					AND t."metadata"->>'migratedFromWalletLedgerId' = l."id"
				)
			)
	);
