/** @deprecated Timeslot offers were removed; kept for older callers/tests. */
export const QUOTE_PROPOSED_SLOT_COUNT = 0

export function normalizeQuoteProposedSlots(raw: unknown): string[] {
	if (!Array.isArray(raw)) return []
	return raw.filter((slot): slot is string => typeof slot === "string" && slot.trim().length > 0)
}

/**
 * Quote timeslots are no longer collected. Accept empty input (and ignore any legacy
 * proposed times) so payment can create the meeting immediately.
 */
export function parseQuoteProposedSlotsForSend(_raw?: string[]): string[] {
	return []
}

/** Instant booking: meeting is ready as soon as the client pays / accepts. */
export function resolveInstantQuoteScheduledAt(row?: { quoteScheduledAt: Date | null }): Date {
	if (row?.quoteScheduledAt) return row.quoteScheduledAt
	return new Date()
}

/**
 * Placeholder `scheduled_at` for the quote-payment appointment before payment.
 * Uses "now" — the session becomes available immediately after payment confirms.
 */
export function resolveQuoteAppointmentPlaceholderSlot(_row?: {
	quoteProposedSlots?: unknown
	quoteScheduledAt?: Date | null
	proposedSlots?: unknown
}): Date {
	const quoteScheduledAt = _row?.quoteScheduledAt
	return resolveInstantQuoteScheduledAt(
		quoteScheduledAt !== null && quoteScheduledAt !== undefined
			? { quoteScheduledAt }
			: undefined
	)
}

/**
 * Resolve the meeting time when accepting a quote.
 * Instant booking: prefer an already-locked schedule, otherwise use now.
 * `selectedSlot` is ignored (legacy clients may still send it).
 */
export function resolveAcceptedQuoteSlot(
	row: {
		quoteProposedSlots?: unknown
		quoteScheduledAt: Date | null
		proposedSlots?: unknown
	},
	_selectedSlot?: string | null
): Date {
	return resolveInstantQuoteScheduledAt(row)
}
