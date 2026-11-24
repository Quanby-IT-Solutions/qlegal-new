ALTER TABLE "dm_conversations"
ADD COLUMN IF NOT EXISTS "super_admin_deleted_at" timestamp;
