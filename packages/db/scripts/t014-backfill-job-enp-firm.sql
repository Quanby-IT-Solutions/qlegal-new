-- T-014 optional backfill: stamp enp_firm_sub_org_id / pairing_basis on OPEN jobs from the ENP's
-- current firm. Not part of the migrations. Run by hand (local/staging first); prod is Ken's call.
-- 1) Dry run (read-only counts):
SELECT 'appointments' AS t, count(*) FROM appointments a
JOIN enp_profiles e ON e.user_id = a.enp_user_id
WHERE a.enp_firm_sub_org_id IS NULL AND e.firm_sub_org_id IS NOT NULL
	AND a.status IN ('pending', 'quote_sent', 'confirmed', 'in_session')
UNION ALL
SELECT 'document_review_requests', count(*) FROM document_review_requests r
JOIN enp_profiles e ON e.user_id = r.enp_user_id
WHERE r.enp_firm_sub_org_id IS NULL AND e.firm_sub_org_id IS NOT NULL
	AND r.status IN ('pending', 'quote_sent', 'approved');
-- 2) Backfill (uncomment after reviewing the counts):
-- BEGIN;
-- UPDATE appointments a SET enp_firm_sub_org_id = e.firm_sub_org_id,
--   pairing_basis = CASE WHEN a.workspace_sub_org_id = e.firm_sub_org_id THEN 'same_firm' ELSE NULL END
-- FROM enp_profiles e
-- WHERE e.user_id = a.enp_user_id AND a.enp_firm_sub_org_id IS NULL AND e.firm_sub_org_id IS NOT NULL
--   AND a.status IN ('pending', 'quote_sent', 'confirmed', 'in_session');
-- UPDATE document_review_requests r SET enp_firm_sub_org_id = e.firm_sub_org_id,
--   pairing_basis = CASE WHEN r.workspace_sub_org_id = e.firm_sub_org_id THEN 'same_firm' ELSE NULL END
-- FROM enp_profiles e
-- WHERE e.user_id = r.enp_user_id AND r.enp_firm_sub_org_id IS NULL AND e.firm_sub_org_id IS NOT NULL
--   AND r.status IN ('pending', 'quote_sent', 'approved');
-- COMMIT;
