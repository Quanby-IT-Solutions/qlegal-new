export const PROFILE_TAB_IDS = [
	"overview",
	"practice-readiness",
	"your-details",
	"client-feedback",
	"consultation-booking",
	"notarial-act",
	"signature",
] as const

export type ProfileTabId = (typeof PROFILE_TAB_IDS)[number]

export type ProfileTabRole = "client" | "lawyer" | "enp"

export const DEFAULT_PROFILE_TAB: ProfileTabId = "overview"

export const PROFILE_TAB_LABELS: Record<ProfileTabId, string> = {
	"overview": "Overview",
	"practice-readiness": "Practice Readiness",
	"your-details": "Your Details",
	"client-feedback": "Client Feedback",
	"consultation-booking": "Consultation Booking",
	"notarial-act": "Notarial Act",
	"signature": "Signature",
}

export const PROFILE_FOCUS_VALUES = [
	"kyc",
	"liveness",
	"notarial",
	"tokens",
	"attestation",
	"wallet",
	"esnapped",
	"commission-certificate",
] as const

export type ProfileFocusValue = (typeof PROFILE_FOCUS_VALUES)[number]

const CLIENT_TABS: ProfileTabId[] = ["overview", "your-details"]

const LAWYER_TABS: ProfileTabId[] = [
	"overview",
	"practice-readiness",
	"your-details",
	"client-feedback",
	"consultation-booking",
]

const ENP_BASE_TABS: ProfileTabId[] = [...LAWYER_TABS, "notarial-act"]

/** Practice-readiness anchors that live under Your Details on client accounts. */
const CLIENT_DETAILS_ANCHORS = new Set([
	"profile-kyc-verification",
	"profile-daily-liveness",
	"profile-esnapped",
	"profile-commission-certificate",
])

const ANCHOR_TO_TAB: Record<string, ProfileTabId> = {
	"profile-tokens": "overview",
	"tour-profile-account-type": "overview",
	"profile-wallet": "overview",
	"profile-kyc-verification": "practice-readiness",
	"profile-daily-liveness": "practice-readiness",
	"profile-esnapped": "practice-readiness",
	"profile-commission-certificate": "practice-readiness",
	"profile-notarial-credentials": "your-details",
	"tour-profile-personal": "your-details",
	"tour-profile-nc-roll": "your-details",
	"tour-profile-nc-roll-date": "your-details",
	"tour-profile-nc-npn": "your-details",
	"tour-profile-nc-expiry": "your-details",
	"tour-profile-nc-ptr": "your-details",
	"tour-profile-nc-ptr-place": "your-details",
	"tour-profile-nc-ptr-date": "your-details",
	"tour-profile-nc-ibp": "your-details",
	"tour-profile-nc-ibp-date": "your-details",
	"tour-profile-nc-mcle-period": "your-details",
	"tour-profile-nc-mcle": "your-details",
	"tour-profile-nc-mcle-date": "your-details",
	"tour-profile-nc-office": "your-details",
	"tour-profile-nc-commission": "your-details",
	"enp-profile-details": "your-details",
	"lawyer-profile-details": "your-details",
	"enp-profile-readiness": "practice-readiness",
	"lawyer-profile-readiness": "practice-readiness",
	"tour-profile-client-reviews": "client-feedback",
	"tour-profile-schedule-availability": "consultation-booking",
	"enp-profile-schedule": "consultation-booking",
	"lawyer-profile-schedule": "consultation-booking",
	"profile-attestation-text": "notarial-act",
	"tour-profile-document-types": "notarial-act",
	"enp-profile-toolkit": "notarial-act",
	"enp-profile-signature": "signature",
}

export function isProfileTabId(value: string | null | undefined): value is ProfileTabId {
	return Boolean(value && (PROFILE_TAB_IDS as readonly string[]).includes(value))
}

export function isProfileFocusValue(value: string | null | undefined): value is ProfileFocusValue {
	return Boolean(value && (PROFILE_FOCUS_VALUES as readonly string[]).includes(value))
}

export function getProfileTabsForRole(
	role: ProfileTabRole,
	options?: { includeSignature?: boolean }
): ProfileTabId[] {
	if (role === "client") return [...CLIENT_TABS]
	if (role === "lawyer") return [...LAWYER_TABS]
	const tabs = [...ENP_BASE_TABS]
	if (options?.includeSignature) tabs.push("signature")
	return tabs
}

export function profileTabItems(tabIds: readonly ProfileTabId[]): Array<{
	id: ProfileTabId
	label: string
}> {
	return tabIds.map(id => ({ id, label: PROFILE_TAB_LABELS[id] }))
}

export function profileAnchorForFocus(focus: string | null | undefined): string | null {
	switch (focus) {
		case "esnapped":
			return "profile-esnapped"
		case "kyc":
			return "profile-kyc-verification"
		case "liveness":
			return "profile-daily-liveness"
		case "notarial":
			return "profile-notarial-credentials"
		case "attestation":
			return "profile-attestation-text"
		case "wallet":
			return "profile-wallet"
		case "commission-certificate":
			return "profile-commission-certificate"
		case "tokens":
			return "profile-tokens"
		default:
			return null
	}
}

function hashToAnchorId(hash: string | null | undefined): string | null {
	if (!hash) return null
	const id = hash.startsWith("#") ? hash.slice(1) : hash
	return id || null
}

/**
 * Map a focus, tour, or section anchor to a tab allowed for this account.
 * Practice-readiness anchors fall back to Your Details on client accounts.
 * Forbidden tabs return null so the caller can fall back to Overview.
 */
export function tabForProfileAnchor(
	anchorId: string | null | undefined,
	allowedTabs: readonly ProfileTabId[]
): ProfileTabId | null {
	if (!anchorId) return null
	const allowed = new Set<string>(allowedTabs)
	const raw = ANCHOR_TO_TAB[anchorId]
	if (raw && allowed.has(raw)) return raw
	if (CLIENT_DETAILS_ANCHORS.has(anchorId) && allowed.has("your-details")) {
		return "your-details"
	}
	return null
}

export function resolveProfileTab(input: {
	tabParam: string | null | undefined
	focusParam?: string | null
	hash?: string | null
	allowedTabs: readonly ProfileTabId[]
}): ProfileTabId {
	const allowed = input.allowedTabs
	const isAllowed = (value: string | null | undefined): value is ProfileTabId =>
		isProfileTabId(value) && allowed.includes(value)

	const focusAnchor = profileAnchorForFocus(input.focusParam)
	if (focusAnchor) {
		return tabForProfileAnchor(focusAnchor, allowed) ?? DEFAULT_PROFILE_TAB
	}

	const fromHash = tabForProfileAnchor(hashToAnchorId(input.hash), allowed)
	if (fromHash) return fromHash

	if (isAllowed(input.tabParam)) return input.tabParam
	return DEFAULT_PROFILE_TAB
}
