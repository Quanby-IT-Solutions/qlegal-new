/** First re-check, then 10 minutes, 1 hour, then daily. */
export function kycAutoSyncBackoffMs(attemptsAfterCheck: number): number {
	if (attemptsAfterCheck <= 1) return 2 * 60_000
	if (attemptsAfterCheck === 2) return 10 * 60_000
	if (attemptsAfterCheck === 3) return 60 * 60_000
	return 24 * 60 * 60_000
}

export const KYC_AUTO_SYNC_MAX_AGE_MS = 14 * 24 * 60 * 60_000
export const KYC_AUTO_SYNC_CLAIM_STALE_MS = 3 * 60_000
export const KYC_AUTO_SYNC_PACE_MS = 400
export const KYC_AUTO_SYNC_BATCH = 20

export function kycAutoSyncGaveUp(createdAt: Date, now: Date): boolean {
	return now.getTime() - createdAt.getTime() > KYC_AUTO_SYNC_MAX_AGE_MS
}

/**
 * A row the auto-sync may claim. A live claim (younger than the stale window) belongs to the
 * other backend. A terminal `decisionAt` is already applied.
 */
export function isKycAutoSyncDue(
	row: {
		status: string
		deletedAt?: Date | null
		decisionAt?: Date | null
		hvTransactionId?: string | null
		createdAt: Date
		autoSyncNextAt?: Date | null
		autoSyncClaimedAt?: Date | null
	},
	now: Date
): boolean {
	if (row.deletedAt) return false
	if (row.decisionAt) return false
	if (row.status !== "needs_review" && row.status !== "started") return false
	if (!row.hvTransactionId?.trim()) return false
	if (kycAutoSyncGaveUp(row.createdAt, now)) return false
	if (row.autoSyncNextAt && row.autoSyncNextAt.getTime() > now.getTime()) return false
	if (
		row.autoSyncClaimedAt &&
		now.getTime() - row.autoSyncClaimedAt.getTime() < KYC_AUTO_SYNC_CLAIM_STALE_MS
	) {
		return false
	}
	return true
}

/**
 * Same terminal status already stored: do not rewrite the profile or send another email.
 * A different terminal status is a correction and is applied again.
 * A newer attempt records the old row and leaves the profile alone.
 */
export function planKycDecisionApply(input: {
	txnStatus: string
	decisionAt: Date | null
	incomingDbStatus: "success" | "fail" | "needs_review"
	newerAttemptId: string | null
}): "skip" | "record_only" | "apply" {
	const terminal = input.incomingDbStatus === "success" || input.incomingDbStatus === "fail"
	if (terminal && input.decisionAt && input.txnStatus === input.incomingDbStatus) return "skip"
	if (input.newerAttemptId) return "record_only"
	return "apply"
}

/** Postgres claim. `FOR UPDATE SKIP LOCKED` is the lock; production has no Redis. */
export function kycAutoSyncClaimSql(limit = KYC_AUTO_SYNC_BATCH): string {
	const size = Number.isInteger(limit) && limit > 0 && limit <= 100 ? limit : KYC_AUTO_SYNC_BATCH
	return `
UPDATE hyperverge_transactions AS t
SET auto_sync_claimed_at = (now() AT TIME ZONE 'UTC'),
    updated_at = (now() AT TIME ZONE 'UTC')
WHERE t.id IN (
  SELECT id
  FROM hyperverge_transactions
  WHERE deleted_at IS NULL
    AND decision_at IS NULL
    AND status IN ('needs_review', 'started')
    AND hv_transaction_id IS NOT NULL
    AND created_at > (now() AT TIME ZONE 'UTC') - interval '14 days'
    AND (auto_sync_next_at IS NULL OR auto_sync_next_at <= (now() AT TIME ZONE 'UTC'))
    AND (
      auto_sync_claimed_at IS NULL
      OR auto_sync_claimed_at < (now() AT TIME ZONE 'UTC') - interval '3 minutes'
    )
  ORDER BY auto_sync_next_at NULLS FIRST, created_at
  LIMIT ${size}
  FOR UPDATE SKIP LOCKED
)
RETURNING t.id, t.user_id, t.hv_transaction_id, t.status, t.created_at, t.auto_sync_attempts
`.trim()
}
