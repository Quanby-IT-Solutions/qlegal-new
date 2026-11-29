export const ENP_JUMP_HASHES = [
	"practice-readiness",
	"your-details",
	"client-feedback",
	"consultation-booking",
	"notarial-act",
	"signature",
] as const

export type EnpJumpHash = (typeof ENP_JUMP_HASHES)[number]

export type EnpJumpSection = {
	hash: EnpJumpHash
	headingId: string
	label: string
}

export const ENP_JUMP_SECTIONS: EnpJumpSection[] = [
	{
		hash: "practice-readiness",
		headingId: "enp-profile-readiness",
		label: "Practice Readiness",
	},
	{
		hash: "your-details",
		headingId: "enp-profile-details",
		label: "Your Details",
	},
	{
		hash: "client-feedback",
		headingId: "enp-profile-feedback",
		label: "Client Feedback",
	},
	{
		hash: "consultation-booking",
		headingId: "enp-profile-schedule",
		label: "Consultation Booking",
	},
	{
		hash: "notarial-act",
		headingId: "enp-profile-toolkit",
		label: "Notarial Act",
	},
	{
		hash: "signature",
		headingId: "enp-profile-signature",
		label: "Signature",
	},
]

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

export const PROFILE_JUMP_HIGHLIGHT_MS = 2000
export const PROFILE_JUMP_HIGHLIGHT_CLASS = "profile-jump-highlight"

const ANCHOR_TO_HASH: Record<string, EnpJumpHash> = {
	"profile-kyc-verification": "practice-readiness",
	"profile-daily-liveness": "practice-readiness",
	"profile-esnapped": "practice-readiness",
	"profile-commission-certificate": "practice-readiness",
	"enp-profile-readiness": "practice-readiness",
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
	"tour-profile-client-reviews": "client-feedback",
	"enp-profile-feedback": "client-feedback",
	"tour-profile-schedule-availability": "consultation-booking",
	"enp-profile-schedule": "consultation-booking",
	"profile-attestation-text": "notarial-act",
	"tour-profile-document-types": "notarial-act",
	"enp-profile-toolkit": "notarial-act",
	"enp-profile-signature": "signature",
}

export function isEnpJumpHash(value: string | null | undefined): value is EnpJumpHash {
	return Boolean(value && (ENP_JUMP_HASHES as readonly string[]).includes(value))
}

export function isProfileFocusValue(value: string | null | undefined): value is ProfileFocusValue {
	return Boolean(value && (PROFILE_FOCUS_VALUES as readonly string[]).includes(value))
}

export function getEnpJumpSections(options?: { includeSignature?: boolean }): EnpJumpSection[] {
	return ENP_JUMP_SECTIONS.filter(
		section => section.hash !== "signature" || options?.includeSignature
	)
}

export function parseProfileHash(hash: string | null | undefined): EnpJumpHash | null {
	if (!hash) return null
	const id = hash.startsWith("#") ? hash.slice(1) : hash
	if (isEnpJumpHash(id)) return id
	return ANCHOR_TO_HASH[id] ?? null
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

export function jumpHashForAnchor(anchorId: string | null | undefined): EnpJumpHash | null {
	if (!anchorId) return null
	if (isEnpJumpHash(anchorId)) return anchorId
	return ANCHOR_TO_HASH[anchorId] ?? null
}
