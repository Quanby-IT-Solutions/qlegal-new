-- Convert legacy cancel-credit PHP remaining into unified availableTokens (₱30 = 1 token).
-- Idempotent: only rows that still have remaining PHP and zero/null amount_tokens (or amount not yet matched).

WITH creditable AS (
	SELECT
		l.id,
		l.user_id,
		FLOOR(COALESCE(l.remaining_value_php, 0) / 30)::int AS tokens
	FROM client_token_ledger l
	WHERE l.entry_type IN ('cancel_credit', 'cancel_credit_migration')
		AND COALESCE(l.remaining_value_php, 0) >= 30
		AND COALESCE(l.amount_tokens, 0) = 0
),
by_user AS (
	SELECT user_id, SUM(tokens)::int AS add_tokens
	FROM creditable
	WHERE tokens > 0
	GROUP BY user_id
)
UPDATE client_token_wallets w
SET
	available_tokens = w.available_tokens + b.add_tokens,
	updated_at = now()
FROM by_user b
WHERE w.user_id = b.user_id;

UPDATE client_token_ledger l
SET
	amount_tokens = FLOOR(COALESCE(l.remaining_value_php, 0) / 30)::int,
	remaining_value_php = FLOOR(COALESCE(l.remaining_value_php, 0) / 30)::int * 30,
	balance_after_tokens = COALESCE(
		(
			SELECT w.available_tokens
			FROM client_token_wallets w
			WHERE w.user_id = l.user_id
		),
		FLOOR(COALESCE(l.remaining_value_php, 0) / 30)::int
	),
	metadata = COALESCE(l.metadata, '{}'::jsonb) || jsonb_build_object(
		'unifiedIntoAvailableTokens', true,
		'creditedTokens', FLOOR(COALESCE(l.remaining_value_php, 0) / 30)::int,
		'phpPerToken', 30
	)
WHERE l.entry_type IN ('cancel_credit', 'cancel_credit_migration')
	AND COALESCE(l.remaining_value_php, 0) >= 30
	AND COALESCE(l.amount_tokens, 0) = 0;
