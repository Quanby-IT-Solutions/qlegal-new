-- Store Notario Billing invoice money with centavos (was integer whole pesos).
ALTER TABLE "notario_billing_invoices"
	ALTER COLUMN "subtotal_php" TYPE double precision USING "subtotal_php"::double precision,
	ALTER COLUMN "vat_php" TYPE double precision USING "vat_php"::double precision,
	ALTER COLUMN "total_php" TYPE double precision USING "total_php"::double precision;
