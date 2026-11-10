import { CONSULTATION_SLOT_TAKEN_MESSAGE, consultationBookingHoldMinutes } from "@repo/contracts"

import {
	calendarHoldsConflict,
	ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE,
	ENP_OPEN_SLOTS_MAX_DAYS,
	generateEnpOpenSlots,
	type BookedHold,
} from "./enp-open-slots"
import { REN_MEETING_BLOCK_MS } from "./ren-meeting-extension"

/** Appointments in these statuses no longer occupy the ENP. */
export const RELEASED_APPOINTMENT_STATUSES = ["cancelled", "declined"] as const

/** Review rows occupy only while the request is still an open hold. */
export const OCCUPYING_REVIEW_STATUSES = ["pending", "quote_sent"] as const

const REN_EXTENSION_BLOCK_MINUTES = REN_MEETING_BLOCK_MS / 60_000
const ALTERNATIVE_LIMIT = 3

export type AppointmentPurpose = "notarization" | "consultation"

export function appointmentOccupiesSlot(status: string): boolean {
	return !(RELEASED_APPOINTMENT_STATUSES as readonly string[]).includes(status)
}

export function reviewOccupiesSlot(status: string): boolean {
	return (OCCUPYING_REVIEW_STATUSES as readonly string[]).includes(status)
}

/**
 * How long a booking occupies the ENP.
 * Both kinds are half-open: a booking may start at the exact minute the previous hold ends.
 * Consultation uses the calendar hold (at least 60 minutes, or the full session if longer).
 * Notarization uses the stored session length, defaulting to 60. Paid extension blocks lengthen either kind.
 */
export function occupiedSpan(input: {
	purpose?: AppointmentPurpose | null
	durationMinutes?: number | null
	extensionBlocks?: number | null
}): { holdMinutes: number; inclusiveEnd: boolean } {
	const blocks = Math.max(0, Math.floor(Number(input.extensionBlocks) || 0))
	if (input.purpose === "consultation") {
		const base = consultationBookingHoldMinutes(input.durationMinutes)
		const raw = Number(input.durationMinutes)
		const session = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 30
		return { holdMinutes: base + blocks * session, inclusiveEnd: false }
	}
	const raw = Number(input.durationMinutes)
	const duration = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 60
	return {
		holdMinutes: duration + blocks * REN_EXTENSION_BLOCK_MINUTES,
		inclusiveEnd: false,
	}
}

export function bookedHoldFor(input: {
	start: string | Date
	purpose?: AppointmentPurpose | null
	durationMinutes?: number | null
	extensionBlocks?: number | null
}): BookedHold | null {
	const startMs = input.start instanceof Date ? input.start.getTime() : Date.parse(input.start)
	if (!Number.isFinite(startMs)) return null
	const span = occupiedSpan(input)
	if (span.holdMinutes <= 0) return null
	return {
		start: new Date(startMs).toISOString(),
		holdMinutes: span.holdMinutes,
		inclusiveEnd: span.inclusiveEnd,
	}
}

export function holdsConflict(left: BookedHold, right: BookedHold): boolean {
	const leftMs = Date.parse(left.start)
	const rightMs = Date.parse(right.start)
	if (!Number.isFinite(leftMs) || !Number.isFinite(rightMs)) return false
	if (left.holdMinutes <= 0 || right.holdMinutes <= 0) return false
	return calendarHoldsConflict(
		{
			startMs: leftMs,
			holdMinutes: left.holdMinutes,
			inclusiveEnd: left.inclusiveEnd === true,
		},
		{
			startMs: rightMs,
			holdMinutes: right.holdMinutes,
			inclusiveEnd: right.inclusiveEnd === true,
		}
	)
}

export function conflictingHold(
	candidate: BookedHold,
	existing: readonly BookedHold[]
): BookedHold | null {
	return existing.find(hold => holdsConflict(candidate, hold)) ?? null
}

/**
 * Critical section used under the per-ENP advisory lock: check, then record.
 * Returns the conflicting hold when the candidate loses.
 */
export function takeSlotIfFree(holds: BookedHold[], candidate: BookedHold): BookedHold | null {
	const conflict = conflictingHold(candidate, holds)
	if (conflict) return conflict
	holds.push(candidate)
	return null
}

/**
 * One-at-a-time claim queue. Production serializes the same check-then-write with
 * `pg_advisory_xact_lock` so two concurrent bookings cannot both pass the read.
 */
export function createSlotClaimQueue() {
	let tail: Promise<void> = Promise.resolve()
	return function claim(holds: BookedHold[], candidate: BookedHold): Promise<BookedHold | null> {
		const run = tail.then(() => takeSlotIfFree(holds, candidate))
		tail = run.then(
			() => undefined,
			() => undefined
		)
		return run
	}
}

export function reviewHoldStarts(row: {
	proposedSlots?: unknown
	quoteProposedSlots?: unknown
	quoteScheduledAt?: Date | string | null
	quoteReviewerProposedSlot?: Date | string | null
}): string[] {
	const starts: string[] = []
	const push = (value: unknown) => {
		if (value instanceof Date) {
			if (!Number.isNaN(value.getTime())) starts.push(value.toISOString())
			return
		}
		if (typeof value !== "string" || !value.trim()) return
		const ms = Date.parse(value)
		if (Number.isFinite(ms)) starts.push(new Date(ms).toISOString())
	}
	for (const list of [row.proposedSlots, row.quoteProposedSlots]) {
		if (!Array.isArray(list)) continue
		for (const slot of list) push(slot)
	}
	push(row.quoteScheduledAt)
	push(row.quoteReviewerProposedSlot)
	return [...new Set(starts)]
}

export function formatSlotLabel(
	iso: string,
	timeZone: string = ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE
): string {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return iso
	return new Intl.DateTimeFormat("en-PH", {
		timeZone,
		weekday: "short",
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	}).format(date)
}

export function formatEnpSlotTakenMessage(
	alternatives: readonly string[],
	timeZone: string = ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE
): string {
	if (alternatives.length === 0) {
		return `${CONSULTATION_SLOT_TAKEN_MESSAGE} No other open times were found in the next two weeks.`
	}
	const labels = alternatives.slice(0, ALTERNATIVE_LIMIT).map(iso => formatSlotLabel(iso, timeZone))
	return `${CONSULTATION_SLOT_TAKEN_MESSAGE} Available times: ${labels.join("; ")}.`
}

export function suggestAlternativeSlots(input: {
	nowMs?: number
	timeZone?: string
	candidate: BookedHold
	holds: readonly BookedHold[]
	availableByDate?: Record<string, ReadonlySet<string> | readonly string[]> | null
	limit?: number
}): string[] {
	const nowMs = input.nowMs ?? Date.now()
	const fromMs = nowMs
	const toMs = fromMs + ENP_OPEN_SLOTS_MAX_DAYS * 24 * 60 * 60_000
	const requested = Date.parse(input.candidate.start)
	const slots = generateEnpOpenSlots({
		fromMs,
		toMs,
		nowMs,
		timeZone: input.timeZone,
		candidateHoldMinutes: input.candidate.holdMinutes,
		candidateInclusiveEnd: input.candidate.inclusiveEnd === true,
		bookedHolds: [...input.holds],
		availableByDate: input.availableByDate,
	})
	return slots
		.filter(iso => Date.parse(iso) !== requested)
		.slice(0, input.limit ?? ALTERNATIVE_LIMIT)
}
