-- Superadmin toggle: when true, ENPs may pay open monthly postpaid statements.
ALTER TABLE "platform_module_flags"
	ADD COLUMN IF NOT EXISTS "postpaid_statement_payment_enabled" boolean DEFAULT false NOT NULL;
