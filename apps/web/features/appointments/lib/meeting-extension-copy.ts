import { formatConsultationDurationLabel } from "@repo/contracts"

/** Short CTA label: "30 min", "1 hour". */
export function formatExtensionBlockShortLabel(blockMinutes: number): string {
	const mins = Math.max(1, Math.floor(blockMinutes))
	if (mins < 60) return `${mins} min`
	const hours = Math.floor(mins / 60)
	const rem = mins % 60
	if (rem === 0) return hours === 1 ? "1 hour" : `${hours} hours`
	if (hours === 1) return `1 hour ${rem} min`
	return `${hours} hours ${rem} min`
}

export function formatExtensionBlockDurationPhrase(blockMinutes: number): string {
	return formatConsultationDurationLabel(Math.max(1, Math.floor(blockMinutes)))
}

export function formatExtensionFeePhp(php: number): string {
	return `₱${Math.max(0, Math.floor(php)).toLocaleString("en-PH")}`
}

/** Resolve extension unit from payment status with REN defaults. */
export function resolveExtensionDisplayUnit(input: {
	extensionBlockMinutes?: number | null
	extensionFeePerBlockPhp?: number | null
	extensionFeeOwedPhp?: number | null
	durationMinutes?: number | null
	isConsultation?: boolean
}): {
	blockMinutes: number
	feePhp: number
	shortLabel: string
	durationPhrase: string
	feeLabel: string
} {
	const blockMinutes =
		typeof input.extensionBlockMinutes === "number" && input.extensionBlockMinutes > 0
			? Math.floor(input.extensionBlockMinutes)
			: input.isConsultation &&
				  typeof input.durationMinutes === "number" &&
				  input.durationMinutes > 0
				? Math.floor(input.durationMinutes)
				: 30
	const feePhp =
		typeof input.extensionFeePerBlockPhp === "number" && input.extensionFeePerBlockPhp >= 0
			? Math.floor(input.extensionFeePerBlockPhp)
			: typeof input.extensionFeeOwedPhp === "number" && input.extensionFeeOwedPhp > 0
				? Math.floor(input.extensionFeeOwedPhp)
				: 50
	return {
		blockMinutes,
		feePhp,
		shortLabel: formatExtensionBlockShortLabel(blockMinutes),
		durationPhrase: formatExtensionBlockDurationPhrase(blockMinutes),
		feeLabel: formatExtensionFeePhp(feePhp),
	}
}

/** Existing ENP-initiated action. The label names who pays. */
export function clientPaysExtensionActionLabel(input: {
	shortLabel: string
	clientFeePhp: number
}): string {
	if (input.clientFeePhp > 0) return `Extend ${input.shortLabel} (client pays)`
	return `Extend ${input.shortLabel} (no client fee)`
}

/** ENP-fault action. The client is not charged. */
export function enpCoversExtensionActionLabel(shortLabel: string): string {
	return `Extend ${shortLabel} (ENP covers fee)`
}

/** Cancel unpaid Client-pays wait and grant the block as ENP-covers. */
export function switchToEnpCoversExtensionActionLabel(): string {
	return "Switch to ENP covers"
}

/** Hint on unpaid Client-pays surfaces while the wait is still open. */
export function unpaidClientPaysEnpCanCoverHint(feeLabel: string): string {
	return `If the client does not pay ${feeLabel}, you can switch to ENP covers (1 Qredit, ₱0 client).`
}

export function renExtensionControls(input: {
	isClient: boolean
	isEnp: boolean
	canRequest: boolean
	canDecide: boolean
	choiceRequired: boolean
}): {
	showRequest: boolean
	showApprove: boolean
	showReject: boolean
	showTimerChoice: boolean
} {
	return {
		showRequest: input.isClient && input.canRequest,
		showApprove: input.isEnp && input.canDecide && !input.choiceRequired,
		showReject: input.isEnp && input.canDecide,
		showTimerChoice: input.isEnp && input.choiceRequired,
	}
}

/** Hide Time-is-up once Extend was taken or the server no longer requires a choice. */
export function shouldHideUnfinishedTimerChoice(input: {
	choiceRequired: boolean
	requestStatus: "none" | "pending" | "approved" | "rejected" | "granted" | "session_ended" | null | undefined
	forceHidden: boolean
}): boolean {
	if (input.forceHidden) return true
	if (!input.choiceRequired) return true
	const status = input.requestStatus
	if (
		status === "approved" ||
		status === "granted" ||
		status === "rejected" ||
		status === "session_ended"
	) {
		return true
	}
	return false
}
