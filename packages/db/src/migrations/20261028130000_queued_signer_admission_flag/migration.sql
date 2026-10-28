-- Superadmin toggle: when true, ENPs may choose queued one-at-a-time on send-quote.
ALTER TABLE "platform_module_flags"
	ADD COLUMN IF NOT EXISTS "queued_signer_admission_enabled" boolean DEFAULT false NOT NULL;
