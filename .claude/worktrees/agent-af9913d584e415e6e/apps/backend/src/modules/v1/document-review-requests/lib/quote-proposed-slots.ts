import { ORPCError } from "@orpc/server"

/** Sub-org / firm quotes offer up to five ENP availability times. Marketplace quotes stay instant. */
export const QUOTE_PROPOSED_SLOT_COUNT = 5

export function normalizeQuoteProposedSlots(raw: unknown): string[] {
	if (!Array.isArray(raw)) return []
	return raw.filter((slot): slot is string => typeof slot === "string" && slot.trim().length > 0)
}

/**
 * Persist offered meeting times for firm/sub-org quotes.
 * Empty input keeps marketplace instant booking (meeting created on payment).
 */
export function parseQuoteProposedSlotsForSend(raw?: string[]): string[] {
	const slots = [...new Set(normalizeQuoteProposedSlots(raw).map(slot => slot.trim()))]
	if (slots.length === 0) return []
	if (slots.length > QUOTE_PROPOSED_SLOT_COUNT) {
		throw new ORPCError("BAD_REQUEST", {
			message: `Offer at most ${QUOTE_PROPOSED_SLOT_COUNT} available times`,
		})
	}

	const now = Date.now()
	for (const iso of slots) {
		const time = Date.parse(iso)
		if (Number.isNaN(time)) {
			throw new ORPCError("BAD_REQUEST", { message: "Each offered time must be a valid timestamp" })
		}
		if (time <= now) {
			throw new ORPCError("BAD_REQUEST", { message: "Offered times must be in the future" })
		}
	}

	return slots
}

/** Firm / sub-org notarization quotes must offer exactly five ENP availability times. */
export function requireFirmNotarizationQuoteSlots(raw?: string[]): string[] {
	const slots = parseQuoteProposedSlotsForSend(raw)
	if (slots.length !== QUOTE_PROPOSED_SLOT_COUNT) {
		throw new ORPCError("BAD_REQUEST", {
			message: `Offer exactly ${QUOTE_PROPOSED_SLOT_COUNT} available times for firm notarization`,
		})
	}
	return slots
}

/** Instant booking: meeting is ready as soon as the client pays / accepts. */
export function resolveInstantQuoteScheduledAt(row?: { quoteScheduledAt: Date | null }): Date {
	if (row?.quoteScheduledAt) return row.quoteScheduledAt
	return new Date()
}

/**
 * Placeholder `scheduled_at` for the quote-payment appointment before payment.
 * Uses the first offered slot when present, otherwise "now".
 */
export function resolveQuoteAppointmentPlaceholderSlot(_row?: {
	quoteProposedSlots?: unknown
	quoteScheduledAt?: Date | null
	proposedSlots?: unknown
}): Date {
	const quoteScheduledAt = _row?.quoteScheduledAt
	if (quoteScheduledAt) return quoteScheduledAt
	const offered = normalizeQuoteProposedSlots(_row?.quoteProposedSlots)
	if (offered[0]) {
		const first = new Date(offered[0])
		if (!Number.isNaN(first.getTime())) return first
	}
	return resolveInstantQuoteScheduledAt(
		quoteScheduledAt !== null && quoteScheduledAt !== undefined ? { quoteScheduledAt } : undefined
	)
}

/**
 * Resolve the meeting time when accepting a quote.
 * Offered slots require the client to pick one; otherwise booking stays instant.
 */
export function resolveAcceptedQuoteSlot(
	row: {
		quoteProposedSlots?: unknown
		quoteScheduledAt: Date | null
		proposedSlots?: unknown
	},
	selectedSlot?: string | null
): Date {
	if (row.quoteScheduledAt) return row.quoteScheduledAt

	const offered = normalizeQuoteProposedSlots(row.quoteProposedSlots)
	if (offered.length === 0) {
		return resolveInstantQuoteScheduledAt(row)
	}

	const selected = selectedSlot?.trim()
	if (!selected || !offered.includes(selected)) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Select one of the notary's offered meeting times",
		})
	}
	return new Date(selected)
}
