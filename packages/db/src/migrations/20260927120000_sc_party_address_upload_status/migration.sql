ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "barangay" text;
--> statement-breakpoint
ALTER TABLE "client_profiles" ADD COLUMN IF NOT EXISTS "city_province" text;
--> statement-breakpoint
ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "sc_upload_status" text;
--> statement-breakpoint
ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "sc_upload_error" text;
--> statement-breakpoint
ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "sc_uploaded_at" timestamp;
--> statement-breakpoint
ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "sc_uploaded_file_keys" text[];
