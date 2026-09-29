/**
 * Limits for the on-demand "refresh pending identity" check. Refreshes are a backup for a late or
 * missed webhook, so they get a small slice of the HyperVerge Results budget and back off as a
 * transaction ages.
 */

export const HYPERVERGE_REFRESH_GLOBAL_KEY = "hv:refresh:global"
export const HYPERVERGE_REFRESH_GLOBAL_WINDOW_MS = 60_000
const HYPERVERGE_REFRESH_DEFAULT_MAX_RPM = 20

export const HYPERVERGE_REFRESH_KICK_WINDOW_MS = 5 * 60_000

const YOUNG_TXN_AGE_MS = 10 * 60_000
const RECENT_TXN_AGE_MS = 60 * 60_000
const YOUNG_TXN_INTERVAL_MS = 15_000
const RECENT_TXN_INTERVAL_MS = 2 * 60_000
const OLD_TXN_INTERVAL_MS = 10 * 60_000

export function hypervergeRefreshMaxRpm(): number {
	const raw = process.env.HYPERVERGE_REFRESH_MAX_RPM
	const n = raw ? Number(raw) : HYPERVERGE_REFRESH_DEFAULT_MAX_RPM
	if (!Number.isFinite(n) || n < 1) return HYPERVERGE_REFRESH_DEFAULT_MAX_RPM
	return Math.floor(n)
}

export function hypervergeRefreshTxnKey(txnId: string): string {
	return `hv:refresh:${txnId}`
}

export function hypervergeRefreshKickKey(txnId: string): string {
	return `hv:refresh-kick:${txnId}`
}

/** Minimum gap between refreshes of one transaction, based on time since the SDK finished. */
export function hypervergeRefreshTxnIntervalMs(
	txn: { sdkCallbackAt: Date | null; createdAt: Date | null },
	now: Date
): number {
	const since = txn.sdkCallbackAt ?? txn.createdAt
	const ageMs = since ? Math.max(0, now.getTime() - since.getTime()) : Number.POSITIVE_INFINITY
	if (ageMs < YOUNG_TXN_AGE_MS) return YOUNG_TXN_INTERVAL_MS
	if (ageMs < RECENT_TXN_AGE_MS) return RECENT_TXN_INTERVAL_MS
	return OLD_TXN_INTERVAL_MS
}
