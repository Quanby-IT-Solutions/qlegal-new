-- Adopt ENP-owned company billing accounts into firm-shared ownership for
-- firms managed by sub_org_admin. Same account IDs are kept (charges/statements/
-- retainers/quote FKs stay valid).
--
-- Requires: 20261107140000_firm_shared_billing_accounts (nullable enp_user_id +
-- firm_company_uidx).
--
-- Collision rule: within a firm, duplicate company names (case-insensitive) keep
-- one canonical name (prefer active, then newest updated_at, then oldest created_at).
-- Others become "{name} ({enp name})" and, if still colliding, append " - {id8}".
-- Migrating names that already exist as firm-shared are always renamed.
--
-- Preflight: pnpm -F @repo/db db:report-firm-billing-adopt
--

WITH managed_firms AS (
	SELECT so.id AS firm_id
	FROM sub_orgs so
	INNER JOIN users owner ON owner.id = so.owner_id
	WHERE so.kind = 'firm'
		AND so.deleted_at IS NULL
		AND owner.platform_role = 'sub_org_admin'
),
firm_enps AS (
	SELECT
		ep.user_id AS enp_user_id,
		COALESCE(
			CASE
				WHEN ep.firm_sub_org_id IS NOT NULL
					AND mf_firm.firm_id IS NOT NULL
				THEN ep.firm_sub_org_id
			END,
			CASE
				WHEN mf_legacy.firm_id IS NOT NULL
				THEN ep.sub_org_id
			END
		) AS firm_id
	FROM enp_profiles ep
	LEFT JOIN managed_firms mf_firm ON mf_firm.firm_id = ep.firm_sub_org_id
	LEFT JOIN managed_firms mf_legacy ON mf_legacy.firm_id = ep.sub_org_id
),
eligible AS (
	SELECT
		a.id,
		a.enp_user_id,
		a.company_name,
		a.status,
		a.updated_at,
		a.created_at,
		fe.firm_id,
		COALESCE(NULLIF(trim(u.name), ''), left(a.enp_user_id, 8)) AS enp_label,
		lower(trim(a.company_name)) AS company_key
	FROM client_billing_accounts a
	INNER JOIN firm_enps fe ON fe.enp_user_id = a.enp_user_id AND fe.firm_id IS NOT NULL
	INNER JOIN users u ON u.id = a.enp_user_id
	WHERE a.enp_user_id IS NOT NULL
		AND a.company_name IS NOT NULL
		AND length(trim(a.company_name)) > 0
),
existing_firm_shared AS (
	SELECT
		a.workspace_sub_org_id AS firm_id,
		lower(trim(a.company_name)) AS company_key
	FROM client_billing_accounts a
	WHERE a.enp_user_id IS NULL
		AND a.workspace_sub_org_id IS NOT NULL
		AND a.company_name IS NOT NULL
		AND length(trim(a.company_name)) > 0
),
ranked AS (
	SELECT
		e.*,
		ROW_NUMBER() OVER (
			PARTITION BY e.firm_id, e.company_key
			ORDER BY
				CASE WHEN e.status = 'active' THEN 0 ELSE 1 END,
				e.updated_at DESC,
				e.created_at ASC,
				e.id ASC
		) AS rn,
		EXISTS (
			SELECT 1
			FROM existing_firm_shared x
			WHERE x.firm_id = e.firm_id AND x.company_key = e.company_key
		) AS name_taken_by_firm_shared
	FROM eligible e
),
to_rename AS (
	SELECT
		r.id,
		r.firm_id,
		trim(r.company_name) AS from_name,
		r.enp_label,
		r.company_key,
		CASE
			WHEN r.name_taken_by_firm_shared OR r.rn > 1 THEN true
			ELSE false
		END AS needs_rename
	FROM ranked r
),
renamed AS (
	SELECT
		t.id,
		t.firm_id,
		t.from_name,
		t.needs_rename,
		CASE
			WHEN NOT t.needs_rename THEN t.from_name
			ELSE trim(t.from_name) || ' (' || t.enp_label || ')'
		END AS candidate_name
	FROM to_rename t
),
-- Second pass: if ENP-qualified names collide within the firm (or with firm-shared), suffix id.
with_suffix AS (
	SELECT
		r.id,
		r.firm_id,
		r.from_name,
		r.needs_rename,
		r.candidate_name,
		lower(trim(r.candidate_name)) AS candidate_key,
		COUNT(*) OVER (
			PARTITION BY r.firm_id, lower(trim(r.candidate_name))
		) AS candidate_dupes,
		ROW_NUMBER() OVER (
			PARTITION BY r.firm_id, lower(trim(r.candidate_name))
			ORDER BY r.id
		) AS candidate_rn
	FROM renamed r
),
final_names AS (
	SELECT
		w.id,
		w.firm_id,
		w.needs_rename,
		CASE
			WHEN w.needs_rename
				AND (
					w.candidate_dupes > 1
					OR EXISTS (
						SELECT 1
						FROM existing_firm_shared x
						WHERE x.firm_id = w.firm_id
							AND x.company_key = w.candidate_key
					)
					OR EXISTS (
						SELECT 1
						FROM ranked keep
						WHERE keep.firm_id = w.firm_id
							AND keep.company_key = w.candidate_key
							AND NOT keep.name_taken_by_firm_shared
							AND keep.rn = 1
							AND keep.id <> w.id
					)
				)
			THEN w.candidate_name || ' - ' || left(w.id, 8)
			ELSE w.candidate_name
		END AS final_name
	FROM with_suffix w
)
UPDATE client_billing_accounts AS accounts
SET
	company_name = f.final_name,
	workspace_sub_org_id = f.firm_id,
	enp_user_id = NULL,
	updated_at = now()
FROM final_names f
WHERE accounts.id = f.id;
