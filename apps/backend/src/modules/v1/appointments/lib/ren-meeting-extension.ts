import { TOKEN_PHP_PER_TOKEN } from "@repo/contracts"

/** First REN block, and each extension the ENP accepts. */
export const REN_MEETING_BLOCK_MS = 30 * 60_000

/** The ENP can add the next block during the last five minutes of the current one. */
export const REN_MEETING_EXTEND_OFFER_MS = 5 * 60_000

/**
 * After the clock hits zero the ENP can still add another block. The meeting is
 * ended only once this decision window has passed.
 */
export const REN_MEETING_EXTENSION_DECISION_MS = 2 * 60_000

/** True while the ENP may press extend: the last 5 minutes, plus the short window after zero. */
export function renMeetingExtensionOfferOpen(input: {
	nowMs: number
	meetingEndsAtMs: number
}): boolean {
	const remainingMs = input.meetingEndsAtMs - input.nowMs
	return (
		remainingMs <= REN_MEETING_EXTEND_OFFER_MS &&
		remainingMs >= -REN_MEETING_EXTENSION_DECISION_MS
	)
}

/**
 * The ENP pressed extend. One block is added onto whatever time is still left,
 * or onto now when the current block has already hit zero.
 */
export function renMeetingEndsAfterEnpExtend(input: {
	nowMs: number
	meetingEndsAtMs: number
}): number {
	return Math.max(input.nowMs, input.meetingEndsAtMs) + REN_MEETING_BLOCK_MS
}

/**
 * The extend button already moved the clock by one block. Confirming the ₱50
 * must not add a second block. A request that has not moved the clock yet
 * (the end is still near the request time) still needs the block applied.
 */
export function renExtensionClockAlreadyApplied(input: {
	extensionRequestedAtMs: number
	meetingEndsAtMs: number
}): boolean {
	return input.meetingEndsAtMs >= input.extensionRequestedAtMs + REN_MEETING_BLOCK_MS - 10_000
}

/** Client session-fee add-on for one extra 30-minute block. Flat; no MDR or VAT. */
export const REN_MEETING_EXTENSION_PHP = TOKEN_PHP_PER_TOKEN

/**
 * A ₱0 notarial quote stays free for the client, including extra 30-minute blocks.
 * A positive quote adds the flat ₱50. The ENP is still debited 1 Qredit per block.
 */
export function renExtensionClientPhpPerBlock(notarialFeePhp: number): number {
	return notarialFeePhp > 0 ? REN_MEETING_EXTENSION_PHP : 0
}

/**
 * A quote proof is allowed while the quote is still unpaid and direct-to-ENP.
 * During a live session the same upload is the receipt for an open extra-30-minute payment.
 */
export function appointmentAcceptsQuotePaymentProof(input: {
	status: string
	quotePaymentChannel: string | null
	hasOpenRenExtensionIntent: boolean
}): boolean {
	if (input.status === "quote_sent" && input.quotePaymentChannel === "external") return true
	return (
		(input.status === "in_session" || input.status === "confirmed") &&
		input.hasOpenRenExtensionIntent
	)
}

/** Marks a meeting_session intent as the payment that starts the next 30 minutes. */
export function isRenMeetingExtensionPayment(metadata: unknown): boolean {
	return Boolean(
		metadata &&
		typeof metadata === "object" &&
		(metadata as { renMeetingExtension?: unknown }).renMeetingExtension === true
	)
}

export function withRenMeetingExtensionMetadata(metadata: unknown): Record<string, unknown> {
	const base =
		metadata && typeof metadata === "object" ? { ...(metadata as Record<string, unknown>) } : {}
	return { ...base, renMeetingExtension: true }
}

export function applyRenMeetingExtensionFee<
	T extends { qreditsConsumed: number; qreditsFeePhp: number; totalPhp: number },
>(breakdown: T, blocks: number, phpPerBlock: number = REN_MEETING_EXTENSION_PHP): T {
	const extraBlocks = Math.max(0, Math.floor(blocks))
	const extraPhp = extraBlocks * Math.max(0, Math.floor(phpPerBlock))
	if (extraPhp <= 0) return breakdown
	return {
		...breakdown,
		qreditsConsumed: breakdown.qreditsConsumed + extraBlocks,
		qreditsFeePhp: breakdown.qreditsFeePhp + extraPhp,
		totalPhp: breakdown.totalPhp + extraPhp,
	}
}

/**
 * How much of the extension fee is still unpaid.
 * A checkout opened before an extension does not cover it, even if it is paid
 * afterward. A checkout opened after the extension covers every block already on the bill.
 */
export function renExtensionAmountStillOwedPhp(input: {
	extensions: { atMs: number; php: number }[]
	payments: { atMs: number; php: number }[]
}): number {
	const events: { atMs: number; kind: "extension" | "payment"; php: number }[] = [
		...input.extensions.map(extension => ({
			atMs: extension.atMs,
			kind: "extension" as const,
			php: Math.max(0, Math.floor(extension.php)),
		})),
		...input.payments.map(payment => ({
			atMs: payment.atMs,
			kind: "payment" as const,
			php: Math.max(0, Math.floor(payment.php)),
		})),
	]
	events.sort((a, b) => a.atMs - b.atMs || (a.kind === "extension" ? -1 : 1))

	let owed = 0
	for (const event of events) {
		if (event.kind === "extension") owed += event.php
		else owed = Math.max(0, owed - event.php)
	}
	return owed
}
