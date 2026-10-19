-- Replace test stubs (e.g. ABC) and truncated codes with allocator-shaped Billeroo company codes.
-- Matches TS allocateBillerooCompanyCode / allocateBillerooFirmCompanyCode:
--   compact = upper(alnum(id))[:12]
--   if compact length < 8: padEnd with '0' to 8
--   code = 'E'|'F' + compact
-- Clears synced_at so the next purchase re-PUTs company name.

UPDATE enp_profiles AS e
SET
	billeroo_company_code = 'E' || CASE
		WHEN length(c.compact) < 8 THEN rpad(CASE WHEN c.compact = '' THEN 'UNKNOWN' ELSE c.compact END, 8, '0')
		ELSE c.compact
	END,
	billeroo_company_synced_at = NULL,
	updated_at = NOW()
FROM (
	SELECT
		user_id,
		left(upper(regexp_replace(user_id, '[^a-zA-Z0-9]', '', 'g')), 12) AS compact
	FROM enp_profiles
) AS c
WHERE e.user_id = c.user_id
	AND (
		e.billeroo_company_code IS NULL
		OR e.billeroo_company_code <> (
			'E' || CASE
				WHEN length(c.compact) < 8 THEN rpad(CASE WHEN c.compact = '' THEN 'UNKNOWN' ELSE c.compact END, 8, '0')
				ELSE c.compact
			END
		)
	)
	AND e.billeroo_company_code IS NOT NULL;

-- Only rewrite firms that already have a stub/wrong code (null stays until first firm buy).
UPDATE sub_orgs AS s
SET
	billeroo_company_code = 'F' || CASE
		WHEN length(c.compact) < 8 THEN rpad(CASE WHEN c.compact = '' THEN 'UNKNOWN' ELSE c.compact END, 8, '0')
		ELSE c.compact
	END,
	billeroo_company_synced_at = NULL,
	updated_at = NOW()
FROM (
	SELECT
		id,
		left(upper(regexp_replace(id, '[^a-zA-Z0-9]', '', 'g')), 12) AS compact
	FROM sub_orgs
	WHERE kind = 'firm' AND deleted_at IS NULL
) AS c
WHERE s.id = c.id
	AND s.billeroo_company_code IS NOT NULL
	AND s.billeroo_company_code <> (
		'F' || CASE
			WHEN length(c.compact) < 8 THEN rpad(CASE WHEN c.compact = '' THEN 'UNKNOWN' ELSE c.compact END, 8, '0')
			ELSE c.compact
		END
	);
