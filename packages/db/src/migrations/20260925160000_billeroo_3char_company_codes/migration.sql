-- Billeroo requires company codes to be exactly 3 characters.
-- Clear invalid / legacy long codes (E…, F…, ABC) so the app reallocates 3-char codes
-- and re-PUTs company name on the next Qredit purchase.

UPDATE enp_profiles
SET
	billeroo_company_code = NULL,
	billeroo_company_synced_at = NULL,
	updated_at = NOW()
WHERE billeroo_company_code IS NOT NULL
	AND (
		billeroo_company_code = 'ABC'
		OR billeroo_company_code !~ '^[0-9A-Za-z]{3}$'
	);

UPDATE sub_orgs
SET
	billeroo_company_code = NULL,
	billeroo_company_synced_at = NULL,
	updated_at = NOW()
WHERE billeroo_company_code IS NOT NULL
	AND (
		billeroo_company_code = 'ABC'
		OR billeroo_company_code !~ '^[0-9A-Za-z]{3}$'
	);
