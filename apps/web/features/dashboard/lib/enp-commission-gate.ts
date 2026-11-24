import type { UserProfile } from "@repo/contracts"

export type EnpCommissionGateContext = "confirm" | "join" | "generic"

const ACCREDITATION_BLOCK_CATEGORIES = new Set([
	"accreditation_pending",
	"pending_hearing",
	"application_rejected",
])

export function isEnpCommissionBlocked(profile: UserProfile | undefined): boolean {
	return profile?.role === "enp" && profile.commissionValidation?.blocked === true
}

/**
 * Commission gate blocks notarization session starts only.
 * Consultations (including staff OFW free bookings) may start without an active commission.
 */
export function commissionBlocksSessionStart(
	commissionBlocked: boolean,
	appointmentPurpose: "notarization" | "consultation" | null | undefined
): boolean {
	if (!commissionBlocked) return false
	return appointmentPurpose !== "consultation"
}

export function isEnpAccreditationBlock(profile: UserProfile | undefined): boolean {
	const category = profile?.commissionValidation?.blockCategory
	return (
		profile?.role === "enp" &&
		category !== undefined &&
		category !== null &&
		ACCREDITATION_BLOCK_CATEGORIES.has(category)
	)
}

/** @deprecated Use isEnpAccreditationBlock */
export function isEnpPendingHearingBlock(profile: UserProfile | undefined): boolean {
	return isEnpAccreditationBlock(profile)
}

export function enpCommissionBlockedBody(profile: UserProfile): string {
	return (
		profile.commissionValidation?.blockReason ??
		"Your notarial commission is not active. You cannot perform notarial acts until your commission is renewed and your profile is updated."
	)
}

export function enpCommissionBlockedAction(profile: UserProfile): {
	href: string
	label: string
} {
	if (isEnpAccreditationBlock(profile)) {
		return {
			href: "/enp-commission-application/apply",
			label: "View application",
		}
	}
	return {
		href: "/profile?focus=notarial",
		label: "Update profile",
	}
}

export function enpCommissionGateContextLine(context: EnpCommissionGateContext): string {
	switch (context) {
		case "confirm":
			return "You cannot confirm appointment requests until your notarial commission is active."
		case "join":
			return "You cannot start or join a notarization session until your notarial commission is active."
		default:
			return "Notarial acts are unavailable until your commission is active."
	}
}
