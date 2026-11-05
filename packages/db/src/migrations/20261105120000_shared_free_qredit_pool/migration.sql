-- Consolidate free (bonus) Qredits onto each ENP's personal wallet so personal + firm
-- workspaces share one free pool. Purchased / debt / postpaid columns stay per-workspace.
-- Canonical pool wallet = enp_profiles.sub_org_id when that org is personal.

-- 0) Ensure a personal wallet row exists for ENPs that only have firm bonus.
INSERT INTO client_token_wallets (
	user_id, workspace_sub_org_id, available_tokens, token_debt,
	bonus_tokens, purchased_tokens, created_at, updated_at
)
SELECT
	ep.user_id,
	ep.sub_org_id,
	0,
	0,
	0,
	0,
	NOW(),
	NOW()
FROM enp_profiles ep
INNER JOIN sub_orgs so ON so.id = ep.sub_org_id AND so.kind = 'personal' AND so.deleted_at IS NULL
WHERE EXISTS (
	SELECT 1
	FROM client_token_wallets w
	INNER JOIN sub_orgs fso ON fso.id = w.workspace_sub_org_id AND fso.kind <> 'personal'
	WHERE w.user_id = ep.user_id AND w.bonus_tokens > 0
)
AND NOT EXISTS (
	SELECT 1
	FROM client_token_wallets pw
	WHERE pw.user_id = ep.user_id AND pw.workspace_sub_org_id = ep.sub_org_id
)
ON CONFLICT (user_id, workspace_sub_org_id) DO NOTHING;

-- 1) Move ALL bonus for each user onto the canonical personal wallet (enp personal org).
WITH totals AS (
	SELECT user_id, SUM(bonus_tokens)::int AS total_bonus
	FROM client_token_wallets
	GROUP BY user_id
	HAVING SUM(bonus_tokens) > 0
),
canonical AS (
	SELECT ep.user_id, ep.sub_org_id AS personal_id
	FROM enp_profiles ep
	INNER JOIN sub_orgs so ON so.id = ep.sub_org_id AND so.kind = 'personal' AND so.deleted_at IS NULL
)
UPDATE client_token_wallets AS w
SET
	bonus_tokens = t.total_bonus,
	updated_at = NOW()
FROM totals t
INNER JOIN canonical c ON c.user_id = t.user_id
WHERE w.user_id = t.user_id
  AND w.workspace_sub_org_id = c.personal_id;

-- 2) Zero bonus on every non-canonical wallet for those users.
UPDATE client_token_wallets AS w
SET
	bonus_tokens = 0,
	updated_at = NOW()
FROM enp_profiles ep
INNER JOIN sub_orgs so ON so.id = ep.sub_org_id AND so.kind = 'personal'
WHERE w.user_id = ep.user_id
  AND w.workspace_sub_org_id <> ep.sub_org_id
  AND w.bonus_tokens <> 0;

-- Also zero leftover firm bonus for users without the enp personal join above.
UPDATE client_token_wallets AS w
SET
	bonus_tokens = 0,
	updated_at = NOW()
FROM sub_orgs so
WHERE so.id = w.workspace_sub_org_id
  AND so.kind <> 'personal'
  AND w.bonus_tokens <> 0;

-- 3) Recompute available_tokens = purchased_tokens + shared_bonus for every wallet
-- that has a personal pool row.
UPDATE client_token_wallets AS w
SET
	available_tokens = w.purchased_tokens + coalesce(pool.bonus_tokens, 0),
	updated_at = NOW()
FROM (
	SELECT
		pw.user_id,
		pw.bonus_tokens
	FROM client_token_wallets pw
	INNER JOIN enp_profiles ep ON ep.user_id = pw.user_id AND ep.sub_org_id = pw.workspace_sub_org_id
	INNER JOIN sub_orgs so ON so.id = pw.workspace_sub_org_id AND so.kind = 'personal'
) AS pool
WHERE w.user_id = pool.user_id;
