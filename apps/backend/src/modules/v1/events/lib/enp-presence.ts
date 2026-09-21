/** ENP is online when lastSeenAt is within this window of now. */
export const ENP_ONLINE_TTL_MS = 3 * 60 * 1000

/** Throttle DB writes from WS ping / connect. */
export const ENP_PRESENCE_HEARTBEAT_MIN_INTERVAL_MS = 30_000

export function isEnpOnline(
	lastSeenAt: Date | string | null | undefined,
	nowMs: number = Date.now()
): boolean {
	if (!lastSeenAt) return false
	const seen = typeof lastSeenAt === "string" ? new Date(lastSeenAt) : lastSeenAt
	const ms = seen.getTime()
	if (!Number.isFinite(ms)) return false
	return nowMs - ms <= ENP_ONLINE_TTL_MS
}

/**
 * Which workspace row to read for directory `isOnline`.
 * Firm-scoped viewers → firm id; marketplace/personal → ENP personal sub-org.
 */
export function directoryPresenceWorkspaceId(
	viewerFirmId: string | null | undefined,
	enpPersonalSubOrgId: string
): string {
	const firm = viewerFirmId?.trim()
	return firm || enpPersonalSubOrgId
}

/** Previous workspace to clear when switching so the other context goes offline immediately. */
export function workspacePresenceIdToClearOnSwitch(
	previousActiveSubOrgId: string | null | undefined,
	nextActiveSubOrgId: string | null | undefined
): string | null {
	const prev = previousActiveSubOrgId?.trim() || null
	const next = nextActiveSubOrgId?.trim() || null
	if (prev && prev !== next) return prev
	return null
}
