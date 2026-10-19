ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "sc_environment" text;
--> statement-breakpoint
UPDATE "registry_acts" SET "sc_environment" = 'stub'
WHERE "sc_environment" IS NULL AND "sc_external_ref" LIKE 'NRID-STUB-%';
