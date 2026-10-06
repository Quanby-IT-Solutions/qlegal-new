import { ORPCError } from "@orpc/server"

/** Legacy quote availability support retained for already-sent quotes. */
export const QUOTE_PROPOSED_SLOT_COUNT = 5

export function normalizeQuoteProposedSlots(raw: unknown): string[] {
	if (!Array.isArray(raw)) return []
	return raw.filter((slot): slot is string => typeof slot === "string" && slot.trim().length > 0)
}

function earliestSignerSchedule(raw: unknown): Date | null {
	if (!Array.isArray(raw)) return null
	const dates = raw
		.map(slot => {
			if (!slot || typeof slot !== "object") return null
			const scheduledAt = (slot as { scheduledAt?: unknown }).scheduledAt
			if (typeof scheduledAt !== "string") return null
			const date = new Date(scheduledAt)
			return Number.isNaN(date.getTime()) ? null : date
		})
		.filter((date): date is Date => date !== null)
	if (!dates.length) return null
	return dates.reduce((earliest, date) => (date < earliest ? date : earliest))
}

/**
 * Persist legacy offered meeting times when a caller still sends them.
 * New quotes use per-signer schedules and send an empty array.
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

/** Consultation quote meeting time chosen by the ENP; null when omitted. Must be in the future. */
export function parseConsultationScheduledAtForSend(raw?: string | null): Date | null {
	const value = raw?.trim()
	if (!value) return null
	const time = Date.parse(value)
	if (Number.isNaN(time)) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Consultation meeting time must be a valid timestamp",
		})
	}
	if (time <= Date.now()) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Consultation meeting time must be in the future",
		})
	}
	return new Date(time)
}

/**
 * Consultation signer schedule fallback: ENP-chosen time, then legacy offered slot,
 * then the client's requested time, otherwise "now".
 */
export function resolveConsultationQuoteSchedule(args: {
	consultationScheduledAt: Date | null
	quoteProposedSlots: string[]
	clientProposedSlots?: unknown
}): string {
	if (args.consultationScheduledAt) return args.consultationScheduledAt.toISOString()
	if (args.quoteProposedSlots[0]) return new Date(args.quoteProposedSlots[0]).toISOString()
	const client = normalizeQuoteProposedSlots(args.clientProposedSlots).find(
		iso => !Number.isNaN(Date.parse(iso))
	)
	return (client ? new Date(client) : new Date()).toISOString()
}

/**
 * Legacy compatibility for callers that still use the old five-slot helper.
 * New quotes use the per-signer schedules instead of requiring availability slots.
 */
export function requireFirmNotarizationQuoteSlots(raw?: string[]): string[] {
	return parseQuoteProposedSlotsForSend(raw)
}

/** Instant booking: meeting is ready as soon as the client pays / accepts. */
export function resolveInstantQuoteScheduledAt(row?: { quoteScheduledAt: Date | null }): Date {
	if (row?.quoteScheduledAt) return row.quoteScheduledAt
	return new Date()
}

/**
 * Placeholder `scheduled_at` for the quote-payment appointment before payment.
 * Uses legacy offered slots, then the earliest signer schedule, otherwise "now".
 */
export function resolveQuoteAppointmentPlaceholderSlot(_row?: {
	quoteProposedSlots?: unknown
	quoteScheduledAt?: Date | null
	proposedSlots?: unknown
	sessionSignerSlots?: unknown
}): Date {
	const quoteScheduledAt = _row?.quoteScheduledAt
	if (quoteScheduledAt) return quoteScheduledAt
	const offered = normalizeQuoteProposedSlots(_row?.quoteProposedSlots)
	if (offered[0]) {
		const first = new Date(offered[0])
		if (!Number.isNaN(first.getTime())) return first
	}
	const signerSchedule = earliestSignerSchedule(_row?.sessionSignerSlots)
	if (signerSchedule) return signerSchedule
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
		sessionSignerSlots?: unknown
	},
	selectedSlot?: string | null
): Date {
	if (row.quoteScheduledAt) return row.quoteScheduledAt

	const offered = normalizeQuoteProposedSlots(row.quoteProposedSlots)
	if (offered.length === 0) {
		const signerSchedule = earliestSignerSchedule(row.sessionSignerSlots)
		if (signerSchedule) return signerSchedule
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
