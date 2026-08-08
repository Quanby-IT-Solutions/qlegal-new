-- Ensure singleton exists with default OFF. Do not overwrite if a super_admin already enabled it.
INSERT INTO "platform_module_flags" ("id", "commission_applications_enabled", "updated_at")
VALUES ('singleton', false, now())
ON CONFLICT ("id") DO NOTHING;
