-- ENP recurring weekly availability (weekday "0"–"6" → HH:mm slots)
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "weekly_availability_json" jsonb;
