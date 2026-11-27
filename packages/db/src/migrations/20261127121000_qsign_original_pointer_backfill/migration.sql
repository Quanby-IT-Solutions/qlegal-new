-- T-015: remember the first sealed package before any revision moves the current pointer.
UPDATE "quicksign_projects"
SET "original_notarized_file_object_id" = "notarized_file_object_id"
WHERE "original_notarized_file_object_id" IS NULL
	AND "notarized_file_object_id" IS NOT NULL
	AND "signing_provider" = 'qsign'
	AND "sealed_at" IS NOT NULL;
