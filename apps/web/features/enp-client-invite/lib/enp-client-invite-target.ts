export const ENP_CLIENT_INVITE_STORAGE_KEY = "qlegal.enpClientInvite.target"

export type EnpClientInviteTarget = {
	enpId: string
	enpDisplayName: string
	inviteToken?: string
}

/** Invite links already consent. Directory and firm picks must be flagged on create. */
export type LockedEnpSource = "invite" | "directory"

export type ResolvedLockedEnp = EnpClientInviteTarget & { source: LockedEnpSource }

function withLockedEnpSource(target: EnpClientInviteTarget): ResolvedLockedEnp {
	return { ...target, source: target.inviteToken ? "invite" : "directory" }
}

export function writeEnpClientInviteTarget(target: EnpClientInviteTarget): void {
	if (typeof window === "undefined") return
	try {
		sessionStorage.setItem(ENP_CLIENT_INVITE_STORAGE_KEY, JSON.stringify(target))
	} catch {
		// Ignore quota / private mode failures — query params still work.
	}
}

export function readEnpClientInviteTarget(): EnpClientInviteTarget | null {
	if (typeof window === "undefined") return null
	try {
		const raw = sessionStorage.getItem(ENP_CLIENT_INVITE_STORAGE_KEY)
		if (!raw) return null
		const parsed = JSON.parse(raw) as Partial<EnpClientInviteTarget>
		const enpId = typeof parsed.enpId === "string" ? parsed.enpId.trim() : ""
		const enpDisplayName =
			typeof parsed.enpDisplayName === "string" ? parsed.enpDisplayName.trim() : ""
		if (!enpId || !enpDisplayName) return null
		const inviteToken = typeof parsed.inviteToken === "string" ? parsed.inviteToken.trim() : ""
		return { enpId, enpDisplayName, ...(inviteToken ? { inviteToken } : {}) }
	} catch {
		return null
	}
}

export function clearEnpClientInviteTarget(): void {
	if (typeof window === "undefined") return
	try {
		sessionStorage.removeItem(ENP_CLIENT_INVITE_STORAGE_KEY)
	} catch {
		// ignore
	}
}

export function bookAppointmentsUploadHref(target: EnpClientInviteTarget): string {
	// The upload dialog lives in the Uploads view's toolbar; the default Calendar view never
	// mounts it, so `upload=1` would land on Transactions without opening anything.
	const params = new URLSearchParams({
		service: "notarization",
		view: "uploads",
		enpId: target.enpId,
		enpName: target.enpDisplayName,
		upload: "1",
	})
	if (target.inviteToken) params.set("enpInviteToken", target.inviteToken)
	return `/book-appointments?${params.toString()}`
}

export function resolveLockedEnpFromSearchParams(
	searchParams: URLSearchParams
): ResolvedLockedEnp | null {
	const enpId = searchParams.get("enpId")?.trim() ?? ""
	const enpDisplayName = searchParams.get("enpName")?.trim() ?? ""
	if (enpId && enpDisplayName) {
		const inviteToken = searchParams.get("enpInviteToken")?.trim() ?? ""
		return withLockedEnpSource({
			enpId,
			enpDisplayName,
			...(inviteToken ? { inviteToken } : {}),
		})
	}
	const stored = readEnpClientInviteTarget()
	return stored ? withLockedEnpSource(stored) : null
}
