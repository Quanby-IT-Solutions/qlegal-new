-- Canonicalize existing direct customer <-> support-staff threads into one shared
-- QLegal Tech Team thread per customer. The operation is idempotent and preserves
-- message provenance in origin_conversation_id.

WITH candidates AS (
	SELECT
		c.id,
		c.created_at,
		CASE
			WHEN lu.platform_role IN ('super_admin', 'maxwell') THEN c.high_user_id
			ELSE c.low_user_id
		END AS customer_user_id
	FROM dm_conversations c
	JOIN users lu ON lu.id = c.low_user_id
	JOIN users hu ON hu.id = c.high_user_id
	WHERE c.kind = 'direct'
	  AND c.merged_into_conversation_id IS NULL
	  AND (
		(lu.platform_role IN ('super_admin', 'maxwell') AND hu.platform_role NOT IN ('super_admin', 'maxwell'))
		OR (hu.platform_role IN ('super_admin', 'maxwell') AND lu.platform_role NOT IN ('super_admin', 'maxwell'))
	  )
), canonical AS (
	SELECT DISTINCT ON (customer_user_id)
		customer_user_id,
		id AS canonical_id
	FROM candidates
	ORDER BY customer_user_id, created_at, id
)
UPDATE dm_conversations c
SET kind = 'team',
	customer_user_id = canonical.customer_user_id,
	updated_at = now()
FROM canonical
WHERE c.id = canonical.canonical_id
	AND NOT EXISTS (
		SELECT 1
		FROM dm_conversations existing
		WHERE existing.kind = 'team'
		  AND existing.merged_into_conversation_id IS NULL
		  AND existing.customer_user_id = canonical.customer_user_id
	);

WITH candidates AS (
	SELECT
		c.id,
		CASE
			WHEN lu.platform_role IN ('super_admin', 'maxwell') THEN c.high_user_id
			ELSE c.low_user_id
		END AS customer_user_id
	FROM dm_conversations c
	JOIN users lu ON lu.id = c.low_user_id
	JOIN users hu ON hu.id = c.high_user_id
	WHERE c.kind = 'direct'
	  AND c.merged_into_conversation_id IS NULL
	  AND (
		(lu.platform_role IN ('super_admin', 'maxwell') AND hu.platform_role NOT IN ('super_admin', 'maxwell'))
		OR (hu.platform_role IN ('super_admin', 'maxwell') AND lu.platform_role NOT IN ('super_admin', 'maxwell'))
	  )
), canonical AS (
	SELECT DISTINCT ON (customer_user_id)
		customer_user_id,
		id AS canonical_id
	FROM (
		SELECT c.id, c.customer_user_id, c.created_at
		FROM dm_conversations c
		WHERE c.kind = 'team'
		  AND c.merged_into_conversation_id IS NULL
	) existing
	ORDER BY customer_user_id, created_at, id
), fallback AS (
	SELECT DISTINCT ON (customer_user_id)
		customer_user_id,
		id AS canonical_id
	FROM candidates
	ORDER BY customer_user_id, id
), chosen AS (
	SELECT customer_user_id, canonical_id FROM canonical
	UNION ALL
	SELECT f.customer_user_id, f.canonical_id
	FROM fallback f
	WHERE NOT EXISTS (
		SELECT 1 FROM canonical c WHERE c.customer_user_id = f.customer_user_id
	)
)
-- dedupe_key is cleared on moved messages: two source threads can hold the same
-- (sender_user_id, dedupe_key), which would collide in the canonical thread on
-- dm_messages_sender_dedupe_key_uidx. The key only guards retried sends in the
-- original thread; origin_conversation_id keeps the provenance.
UPDATE dm_messages m
SET origin_conversation_id = m.conversation_id,
	conversation_id = chosen.canonical_id,
	dedupe_key = NULL
FROM candidates source
JOIN chosen ON chosen.customer_user_id = source.customer_user_id
WHERE source.id <> chosen.canonical_id
	AND m.conversation_id = source.id;

WITH candidates AS (
	SELECT
		c.id,
		CASE
			WHEN lu.platform_role IN ('super_admin', 'maxwell') THEN c.high_user_id
			ELSE c.low_user_id
		END AS customer_user_id
	FROM dm_conversations c
	JOIN users lu ON lu.id = c.low_user_id
	JOIN users hu ON hu.id = c.high_user_id
	WHERE c.kind = 'direct'
	  AND c.merged_into_conversation_id IS NULL
	  AND (
		(lu.platform_role IN ('super_admin', 'maxwell') AND hu.platform_role NOT IN ('super_admin', 'maxwell'))
		OR (hu.platform_role IN ('super_admin', 'maxwell') AND lu.platform_role NOT IN ('super_admin', 'maxwell'))
	  )
), canonical AS (
	SELECT DISTINCT ON (customer_user_id)
		customer_user_id,
		id AS canonical_id
	FROM dm_conversations
	WHERE kind = 'team' AND merged_into_conversation_id IS NULL
	ORDER BY customer_user_id, created_at, id
)
UPDATE dm_conversations c
SET merged_into_conversation_id = canonical.canonical_id,
	updated_at = now()
FROM candidates source
JOIN canonical ON canonical.customer_user_id = source.customer_user_id
WHERE c.id = source.id
	AND c.id <> canonical.canonical_id;
