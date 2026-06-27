import { ORPCError } from "@orpc/server"

export const QUOTE_PROPOSED_SLOT_COUNT = 5

export function normalizeQuoteProposedSlots(raw: unknown): string[] {
	if (!Array.isArray(raw)) return []
	return raw.filter((slot): slot is string => typeof slot === "string" && slot.trim().length > 0)
}

/** Parse and validate ENP-offered quote slots (exactly five unique future ISO timestamps). */
export function parseQuoteProposedSlotsForSend(raw: string[]): string[] {
	if (raw.length !== QUOTE_PROPOSED_SLOT_COUNT) {
		throw new ORPCError("BAD_REQUEST", {
			message: `Quote must include exactly ${QUOTE_PROPOSED_SLOT_COUNT} proposed notarization times`,
		})
	}

	const parsed: string[] = []
	const seen = new Set<number>()
	const now = Date.now()

	for (const [index, slot] of raw.entries()) {
		const trimmed = slot.trim()
		if (!trimmed) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Proposed time ${index + 1} is empty`,
			})
		}
		const date = new Date(trimmed)
		if (Number.isNaN(date.getTime())) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Proposed time ${index + 1} is not a valid date`,
			})
		}
		const ms = date.getTime()
		if (ms <= now) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Proposed time ${index + 1} must be in the future`,
			})
		}
		if (seen.has(ms)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Each proposed time must be unique",
			})
		}
		seen.add(ms)
		parsed.push(date.toISOString())
	}

	parsed.sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
	return parsed
}

function slotsMatch(a: Date, b: Date): boolean {
	return Math.abs(a.getTime() - b.getTime()) < 60_000
}

function quoteSlotFallbackDate(row: {
	quoteScheduledAt: Date | null
	proposedSlots: unknown
}): Date {
	if (row.quoteScheduledAt) return row.quoteScheduledAt

	const clientSlots = normalizeQuoteProposedSlots(row.proposedSlots)
	for (const slot of clientSlots) {
		const d = new Date(slot)
		if (!Number.isNaN(d.getTime())) return d
	}

	const fallback = new Date()
	fallback.setMinutes(0, 0, 0)
	fallback.setHours(fallback.getHours() + 1)
	return fallback
}

/**
 * Placeholder `scheduled_at` for the quote-payment appointment before the client accepts.
 * Uses the earliest ENP-offered slot when present — the client picks the final time on accept.
 */
export function resolveQuoteAppointmentPlaceholderSlot(row: {
	quoteProposedSlots: unknown
	quoteScheduledAt: Date | null
	proposedSlots: unknown
}): Date {
	const offered = normalizeQuoteProposedSlots(row.quoteProposedSlots)
	if (offered.length > 0) {
		const sorted = [...offered].sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
		return new Date(sorted[0]!)
	}
	return quoteSlotFallbackDate(row)
}

export function resolveAcceptedQuoteSlot(
	row: {
		quoteProposedSlots: unknown
		quoteScheduledAt: Date | null
		proposedSlots: unknown
	},
	selectedSlot?: string | null
): Date {
	const offered = normalizeQuoteProposedSlots(row.quoteProposedSlots)
	if (offered.length > 0) {
		const selectedRaw = (
			selectedSlot?.trim() || (offered.length === 1 ? (offered[0] ?? "") : "")
		).trim()
		if (!selectedRaw) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Select one of the proposed notarization times before accepting",
			})
		}
		const selectedDate = new Date(selectedRaw)
		if (Number.isNaN(selectedDate.getTime())) {
			throw new ORPCError("BAD_REQUEST", { message: "Invalid selected time" })
		}
		const match = offered.find(slot => slotsMatch(new Date(slot), selectedDate))
		if (!match) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Selected time must be one of the options your notary proposed",
			})
		}
		return new Date(match)
	}

	if (row.quoteScheduledAt) return row.quoteScheduledAt

	return quoteSlotFallbackDate(row)
}
