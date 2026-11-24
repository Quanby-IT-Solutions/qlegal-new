/** ENP is online when lastSeenAt is within this window of now. */
export const ENP_ONLINE_TTL_MS = 3 * 60 * 1000

/** Throttle DB writes from WS connect / keepalive. */
export const ENP_PRESENCE_HEARTBEAT_MIN_INTERVAL_MS = 30_000

/**
 * How often the server re-stamps presence while the socket stays open.
 * Browser timers are throttled in background tabs, so the client ping cannot
 * be the thing that keeps a connected notary online.
 */
export const ENP_PRESENCE_KEEPALIVE_MS = 60_000

export function livePresenceKey(userId: string): string {
	return `presence:live:${userId}`
}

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
 * Online when the DB heartbeat for this workspace is fresh, or a live socket
 * is currently stamped on that same workspace.
 *
 * The live stamp covers a connected tab whose DB row was written to a different
 * sub-org, or whose timestamp reads stale across instances.
 */
export function isOnlineInWorkspace(
	lastSeenAt: Date | string | null | undefined,
	liveWorkspaceId: string | null | undefined,
	expectedWorkspaceId: string | null | undefined,
	nowMs: number = Date.now()
): boolean {
	if (isEnpOnline(lastSeenAt, nowMs)) return true
	const expected = expectedWorkspaceId?.trim()
	const live = liveWorkspaceId?.trim()
	return Boolean(expected && live && expected === live)
}

/**
 * Workspace id both the heartbeat and the directory/chat reads must share.
 *
 * Marketplace and chat join `enp_profiles.sub_org_id`. The session's active
 * sub-org is often the client profile's personal org, a different id, so
 * stamping that left a connected notary looking offline.
 * Firm context stamps the firm id, which is what a firm-scoped directory reads.
 */
export function presenceWorkspaceToStamp(input: {
	activeContext: "personal" | "firm"
	activeSubOrgId: string | null
	enpSubOrgId: string | null
	firmSubOrgId: string | null
}): string | null {
	if (input.activeContext === "firm") {
		return input.firmSubOrgId?.trim() || input.activeSubOrgId?.trim() || null
	}
	if (input.enpSubOrgId?.trim()) return input.enpSubOrgId.trim()
	return input.activeSubOrgId?.trim() || null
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
