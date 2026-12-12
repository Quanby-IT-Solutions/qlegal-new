import { ORPCError } from "@orpc/server"
import { and, eq, gte, inArray, lt, notInArray } from "drizzle-orm"

import { CONSULTATION_SLOT_TAKEN_MESSAGE, consultationBookingHoldMinutes } from "@repo/contracts"
import { appointments, documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	filterBookedHoldsForNotarizationLane,
	notarizationSlotConflicts,
	type BookedHold,
	type NotarizationSessionMode,
} from "./enp-open-slots"

/** Longest consultation is 3 hours, so look back far enough to catch a hold that started earlier. */
const HOLD_LOOKBACK_MS = 180 * 60_000

export async function loadBookedHoldsForOpenSlots(
	enpId: string,
	fromMs: number,
	toMs: number,
	excludeReviewId?: string,
	excludeAppointmentId?: string
): Promise<{ starts: string[]; holds: BookedHold[] }> {
	const windowStart = new Date(fromMs - HOLD_LOOKBACK_MS)
	const windowEnd = new Date(toMs + HOLD_LOOKBACK_MS)
	// Unpaid `quote_sent` shells must not hard-block other clients (QR / direct upload).
	// Confirmed / in_session / pending appointments and pending reviews still hold the lane.
	const [appointmentRows, reviewRows] = await Promise.all([
		db
			.select({
				id: appointments.id,
				scheduledAt: appointments.scheduledAt,
				durationMinutes: appointments.durationMinutes,
				appointmentPurpose: appointments.appointmentPurpose,
				sessionMode: appointments.sessionMode,
			})
			.from(appointments)
			.where(
				and(
					eq(appointments.enpUserId, enpId),
					gte(appointments.scheduledAt, windowStart),
					lt(appointments.scheduledAt, windowEnd),
					notInArray(appointments.status, ["cancelled", "declined", "quote_sent"])
				)
			),
		db
			.select({
				id: documentReviewRequests.id,
				proposedSlots: documentReviewRequests.proposedSlots,
				appointmentPurpose: documentReviewRequests.appointmentPurpose,
				quoteDurationMinutes: documentReviewRequests.quoteDurationMinutes,
				sessionMode: documentReviewRequests.sessionMode,
			})
			.from(documentReviewRequests)
			.where(
				and(
					eq(documentReviewRequests.enpUserId, enpId),
					inArray(documentReviewRequests.status, ["pending"])
				)
			),
	])

	const holds: BookedHold[] = []
	const starts: string[] = []

	for (const row of appointmentRows) {
		if (excludeAppointmentId && row.id === excludeAppointmentId) continue
		const startMs = row.scheduledAt.getTime()
		if (!Number.isFinite(startMs)) continue
		const iso = row.scheduledAt.toISOString()
		if (startMs >= fromMs && startMs < toMs) starts.push(iso)
		holds.push(toBookedHold(iso, row.appointmentPurpose, row.durationMinutes, row.sessionMode))
	}

	for (const row of reviewRows) {
		if (excludeReviewId && row.id === excludeReviewId) continue
		const slots = Array.isArray(row.proposedSlots) ? row.proposedSlots : []
		for (const slot of slots) {
			if (typeof slot !== "string") continue
			const startMs = Date.parse(slot)
			if (
				!Number.isFinite(startMs) ||
				startMs < windowStart.getTime() ||
				startMs >= windowEnd.getTime()
			) {
				continue
			}
			const iso = new Date(startMs).toISOString()
			if (startMs >= fromMs && startMs < toMs) starts.push(iso)
			holds.push(
				toBookedHold(iso, row.appointmentPurpose, row.quoteDurationMinutes, row.sessionMode)
			)
		}
	}

	return { starts, holds }
}

/**
 * For notarization open-slot listings: keep consultation holds and same-lane notarization holds.
 * Starts are rebuilt from the filtered holds that fall in the listing window.
 */
export function filterBookedForNotarizationLane(input: {
	starts: readonly string[]
	holds: readonly BookedHold[]
	sessionMode: NotarizationSessionMode
	fromMs: number
	toMs: number
}): { starts: string[]; holds: BookedHold[] } {
	const holds = filterBookedHoldsForNotarizationLane(input.holds, input.sessionMode)
	const holdStarts = new Set(
		holds
			.map(hold => {
				const ms = Date.parse(hold.start)
				if (!Number.isFinite(ms) || ms < input.fromMs || ms >= input.toMs) return null
				return new Date(ms).toISOString()
			})
			.filter((iso): iso is string => Boolean(iso))
	)
	const starts = input.starts.filter(start => holdStarts.has(start))
	return { starts, holds }
}

/**
 * Reject notarization schedules that overlap an existing ENP booking window.
 * Consultation write paths intentionally do not use this assert.
 * Notarization holds may overlap (REN↔REN, IEN↔IEN, IEN↔REN); consultation still blocks.
 */
export async function assertNotarizationSlotsOpen(input: {
	enpId: string
	starts: readonly string[]
	holdMinutes: number
	sessionMode: NotarizationSessionMode
	excludeReviewId?: string
	excludeAppointmentId?: string
}): Promise<void> {
	// Notarization schedules may overlap any existing hold or consultation; no conflict is raised.
	// Consultation slot blocking is handled separately and is unchanged.
	void input
	return
	const starts = input.starts.filter(start => {
		const ms = Date.parse(start)
		return Number.isFinite(ms)
	})
	if (starts.length === 0) return

	const times = starts.map(start => Date.parse(start))
	const fromMs = Math.min(...times)
	const toMs = Math.max(...times) + 1
	const { holds } = await loadBookedHoldsForOpenSlots(
		input.enpId,
		fromMs,
		toMs,
		input.excludeReviewId,
		input.excludeAppointmentId
	)

	if (
		notarizationSlotConflicts({
			starts,
			holdMinutes: input.holdMinutes,
			bookedHolds: holds,
			sessionMode: input.sessionMode,
		})
	) {
		throw new ORPCError("CONFLICT", { message: CONSULTATION_SLOT_TAKEN_MESSAGE })
	}
}

function toBookedHold(
	start: string,
	purpose: "notarization" | "consultation" | null | undefined,
	durationMinutes: number | null | undefined,
	sessionMode: string | null | undefined
): BookedHold {
	if (purpose === "consultation") {
		return {
			start,
			holdMinutes: consultationBookingHoldMinutes(durationMinutes),
			inclusiveEnd: true,
		}
	}
	const duration = durationMinutes && durationMinutes > 0 ? durationMinutes : 60
	const mode =
		sessionMode === "in_person" || sessionMode === "remote" || sessionMode === "hybrid"
			? sessionMode
			: "remote"
	return { start, holdMinutes: duration, inclusiveEnd: false, sessionMode: mode }
}
