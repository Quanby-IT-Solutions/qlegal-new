import { ORPCError } from "@orpc/server"
import { and, eq, gte, inArray, lt, notInArray } from "drizzle-orm"

import {
	CONSULTATION_SLOT_TAKEN_MESSAGE,
	consultationBookingHoldMinutes,
} from "@repo/contracts"
import { appointments, documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { notarizationSlotConflicts, type BookedHold } from "./enp-open-slots"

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
	const [appointmentRows, reviewRows] = await Promise.all([
		db
			.select({
				id: appointments.id,
				scheduledAt: appointments.scheduledAt,
				durationMinutes: appointments.durationMinutes,
				appointmentPurpose: appointments.appointmentPurpose,
			})
			.from(appointments)
			.where(
				and(
					eq(appointments.enpUserId, enpId),
					gte(appointments.scheduledAt, windowStart),
					lt(appointments.scheduledAt, windowEnd),
					notInArray(appointments.status, ["cancelled", "declined"])
				)
			),
		db
			.select({
				id: documentReviewRequests.id,
				proposedSlots: documentReviewRequests.proposedSlots,
				appointmentPurpose: documentReviewRequests.appointmentPurpose,
				quoteDurationMinutes: documentReviewRequests.quoteDurationMinutes,
			})
			.from(documentReviewRequests)
			.where(
				and(
					eq(documentReviewRequests.enpUserId, enpId),
					inArray(documentReviewRequests.status, ["pending", "quote_sent"])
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
		holds.push(toBookedHold(iso, row.appointmentPurpose, row.durationMinutes))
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
			holds.push(toBookedHold(iso, row.appointmentPurpose, row.quoteDurationMinutes))
		}
	}

	return { starts, holds }
}

/**
 * Reject notarization schedules that overlap an existing ENP booking window.
 * Consultation write paths intentionally do not use this assert.
 */
export async function assertNotarizationSlotsOpen(input: {
	enpId: string
	starts: readonly string[]
	holdMinutes: number
	excludeReviewId?: string
	excludeAppointmentId?: string
}): Promise<void> {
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
		})
	) {
		throw new ORPCError("CONFLICT", { message: CONSULTATION_SLOT_TAKEN_MESSAGE })
	}
}

function toBookedHold(
	start: string,
	purpose: "notarization" | "consultation" | null | undefined,
	durationMinutes: number | null | undefined
): BookedHold {
	if (purpose === "consultation") {
		return {
			start,
			holdMinutes: consultationBookingHoldMinutes(durationMinutes),
			inclusiveEnd: true,
		}
	}
	const duration = durationMinutes && durationMinutes > 0 ? durationMinutes : 60
	return { start, holdMinutes: duration, inclusiveEnd: false }
}
