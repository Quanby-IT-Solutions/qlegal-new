-- QUA-657: a stable link from a QuickSign signer to the platform user it stands for, so a
-- meeting-scope Complete can stamp quicksign_signers.signed_at without matching by email.
-- Written when the meeting roster syncs onto the project. Additive and idempotent. Existing
-- rows stay NULL (no backfill) and are filled the next time the roster is synced.
ALTER TABLE "quicksign_signers"
	ADD COLUMN IF NOT EXISTS "user_id" text;
--> statement-breakpoint

DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'quicksign_signers_user_id_users_id_fk'
	) THEN
		ALTER TABLE "quicksign_signers"
			ADD CONSTRAINT "quicksign_signers_user_id_users_id_fk"
			FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE SET NULL;
	END IF;
END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "quicksign_signers_project_user_idx"
	ON "quicksign_signers" ("project_id", "user_id");
