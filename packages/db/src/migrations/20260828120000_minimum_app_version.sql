-- BEN-4 — publish the minimum supported app version (NFR-REL-02).
--
-- On the maintenance-mode singleton because it is read by the same public call as the kill
-- switch: a user on a build below the minimum cannot authenticate to find out they are
-- below it, and two fetches would be two chances to fail.
--
-- Null means no minimum, which is the shipped state.
ALTER TABLE "maintenance_mode" ADD COLUMN "minimum_ios_version" text;
ALTER TABLE "maintenance_mode" ADD COLUMN "minimum_android_version" text;
