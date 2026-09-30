ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS "void_request_attachment_file_id" text REFERENCES "file_objects"("id") ON DELETE SET NULL;
