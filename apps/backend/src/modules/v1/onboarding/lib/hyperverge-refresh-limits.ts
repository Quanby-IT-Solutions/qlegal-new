/**
 * Limits for the on-demand "refresh pending identity" check. The check only reads stored
 * HyperVerge results, so the one limit left guards re-running success side effects.
 */

export const HYPERVERGE_REFRESH_KICK_WINDOW_MS = 5 * 60_000

export function hypervergeRefreshKickKey(txnId: string): string {
	return `hv:refresh-kick:${txnId}`
}
