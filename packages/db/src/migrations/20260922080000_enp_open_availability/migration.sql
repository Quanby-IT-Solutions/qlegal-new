-- ENP-editable open booking availability (date → HH:mm slots)
ALTER TABLE "enp_profiles"
	ADD COLUMN IF NOT EXISTS "open_availability_json" jsonb;
