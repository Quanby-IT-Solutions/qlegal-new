-- ENP (personal) and firm Billeroo company codes share one Billeroo namespace, but the
-- per-table unique indexes cannot stop an ENP and a firm holding the same code.
-- Resolve existing clashes: the firm keeps the code, the ENP's code is cleared and gets a
-- free one on its next Billeroo purchase. The firm's synced_at is cleared so its company
-- name is re-PUT (the ENP may have overwritten it).

UPDATE sub_orgs AS s
SET
	billeroo_company_synced_at = NULL,
	updated_at = NOW()
WHERE s.billeroo_company_code IS NOT NULL
	AND EXISTS (
		SELECT 1 FROM enp_profiles AS e WHERE e.billeroo_company_code = s.billeroo_company_code
	);

UPDATE enp_profiles AS e
SET
	billeroo_company_code = NULL,
	billeroo_company_synced_at = NULL,
	updated_at = NOW()
WHERE e.billeroo_company_code IS NOT NULL
	AND EXISTS (
		SELECT 1 FROM sub_orgs AS s WHERE s.billeroo_company_code = e.billeroo_company_code
	);
