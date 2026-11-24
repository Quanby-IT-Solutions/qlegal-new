import {
	consultationTimeBlockQredits,
	DEFAULT_CONSULTATION_DURATION_MINUTES,
} from "@repo/contracts"

import {
	REN_MEETING_BLOCK_MS,
	REN_MEETING_EXTENSION_PHP,
	renExtensionClientPhpPerBlock,
} from "./ren-meeting-extension"

export type MeetingTimeExtensionPurpose = "consultation" | "notarization" | string | null | undefined

export type MeetingTimeExtensionPolicy = {
	/** Minutes added when the ENP extends once. */
	blockMinutes: number
	blockMs: number
	/** Client PHP charged per extension block (0 when the quote fee is ₱0). */
	extensionPhp: number
	/** ENP Qredits debited when the extension is granted. */
	tokens: number
	isConsultation: boolean
}

/**
 * REN keeps fixed +30 min / ₱50 / 1 Qredit.
 * Free consultations (₱0 session fee, e.g. staff OFW) use the same REN economics
 * so client-paid extensions are ₱50 / ENP 1 Qredit / +30 min.
 * Paid consultations reuse the quoted duration and full session fee (and proportional Qredits).
 */
export function resolveMeetingTimeExtensionPolicy(input: {
	appointmentPurpose?: MeetingTimeExtensionPurpose
	durationMinutes?: number | null
	sessionFeePhp: number
	/** Consultation only: overseas clients pay 5 Qredits / 30 min. */
	isInPhilippines?: boolean | null
	/** Consultation time Qredit multiplier (e.g. 0.5 for sales OFW promo). */
	timeMultiplier?: number | null
}): MeetingTimeExtensionPolicy {
	const isConsultation = (input.appointmentPurpose ?? "notarization") === "consultation"
	const sessionFeePhp = Math.max(0, Math.floor(Number(input.sessionFeePhp) || 0))

	if (!isConsultation) {
		return {
			blockMinutes: 30,
			blockMs: REN_MEETING_BLOCK_MS,
			extensionPhp: renExtensionClientPhpPerBlock(sessionFeePhp),
			tokens: 1,
			isConsultation: false,
		}
	}

	// Free / waived consultations: client pays ₱50, ENP 1 Qredit, +30 min (REN economics).
	if (sessionFeePhp === 0) {
		return {
			blockMinutes: 30,
			blockMs: REN_MEETING_BLOCK_MS,
			extensionPhp: REN_MEETING_EXTENSION_PHP,
			tokens: 1,
			isConsultation: true,
		}
	}

	const rawDuration = Number(input.durationMinutes)
	const blockMinutes =
		Number.isFinite(rawDuration) && rawDuration > 0
			? Math.floor(rawDuration)
			: DEFAULT_CONSULTATION_DURATION_MINUTES

	return {
		blockMinutes,
		blockMs: blockMinutes * 60_000,
		extensionPhp: sessionFeePhp,
		tokens: consultationTimeBlockQredits(blockMinutes, {
			isInPhilippines: input.isInPhilippines,
			timeMultiplier: input.timeMultiplier,
		}),
		isConsultation: true,
	}
}

/** Format a short CTA/label for the extension block (e.g. "30 min", "1 hour"). */
export function formatExtensionBlockShortLabel(blockMinutes: number): string {
	const mins = Math.max(1, Math.floor(blockMinutes))
	if (mins < 60) return `${mins} min`
	const hours = Math.floor(mins / 60)
	const rem = mins % 60
	if (rem === 0) return hours === 1 ? "1 hour" : `${hours} hours`
	if (hours === 1) return `1 hour ${rem} min`
	return `${hours} hours ${rem} min`
}

/** Human duration phrase used in toast/dialog copy ("30 minutes", "1 hour"). */
export function formatExtensionBlockDurationPhrase(blockMinutes: number): string {
	const mins = Math.max(1, Math.floor(blockMinutes))
	if (mins < 60) return `${mins} minutes`
	const hours = Math.floor(mins / 60)
	const rem = mins % 60
	if (rem === 0) return hours === 1 ? "1 hour" : `${hours} hours`
	if (hours === 1) return `1 hour ${rem} minutes`
	return `${hours} hours ${rem} minutes`
}

export { REN_MEETING_EXTENSION_PHP }
