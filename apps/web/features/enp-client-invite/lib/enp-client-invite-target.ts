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
	return `/transactions?${params.toString()}`
}

/**
 * Lock only from explicit URL handoff params (`enpId` + `enpName`).
 * Do not fall back to sessionStorage — a prior Find a Notary / invite / booking
 * write would otherwise stick “Your notary” on a later plain Upload a Document.
 */
export function resolveLockedEnpFromSearchParams(
	searchParams: URLSearchParams
): ResolvedLockedEnp | null {
	const enpId = searchParams.get("enpId")?.trim() ?? ""
	const enpDisplayName = searchParams.get("enpName")?.trim() ?? ""
	if (!enpId || !enpDisplayName) return null
	const inviteToken = searchParams.get("enpInviteToken")?.trim() ?? ""
	return withLockedEnpSource({
		enpId,
		enpDisplayName,
		...(inviteToken ? { inviteToken } : {}),
	})
}

/**
 * Firm clients may only lock a notary who is in their firm directory.
 * Stale directory/invite URL params (independent ENPs) must not stick the upload UI.
 * While `firmNotaryIds` is null (directory still loading), return null so a non-firm
 * lock is never shown as “Your notary”.
 */
export function effectiveLockedEnpForUpload<T extends { id: string }>(args: {
	lockedEnp: T | null | undefined
	isFirmClient: boolean
	firmNotaryIds: ReadonlySet<string> | null
}): T | null {
	const locked = args.lockedEnp ?? null
	if (!locked) return null
	if (!args.isFirmClient) return locked
	if (!args.firmNotaryIds) return null
	return args.firmNotaryIds.has(locked.id) ? locked : null
}

/** Query keys that pin a locked ENP on create/upload URLs. */
export const LOCKED_ENP_SEARCH_PARAM_KEYS = ["enpId", "enpName", "enpInviteToken"] as const

export function stripLockedEnpSearchParams(searchParams: URLSearchParams): URLSearchParams {
	const next = new URLSearchParams(searchParams.toString())
	for (const key of LOCKED_ENP_SEARCH_PARAM_KEYS) next.delete(key)
	return next
}
