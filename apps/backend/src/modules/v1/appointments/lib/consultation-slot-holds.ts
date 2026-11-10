import { and, eq, gte, inArray, lt, notInArray } from "drizzle-orm"

import { appointments, documentReviewRequests, sessionRooms } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import type { BookedHold } from "./enp-open-slots"
import {
	appointmentOccupiesSlot,
	bookedHoldFor,
	OCCUPYING_REVIEW_STATUSES,
	RELEASED_APPOINTMENT_STATUSES,
	reviewHoldStarts,
	reviewOccupiesSlot,
	type AppointmentPurpose,
} from "./enp-slot-occupancy"

/** Long enough to catch a 3-hour consultation plus later extension blocks. */
const HOLD_LOOKBACK_MS = 12 * 60 * 60_000

type HoldReader = Pick<typeof db, "select">

export async function loadBookedHoldsForOpenSlots(
	enpId: string,
	fromMs: number,
	toMs: number,
	options?: {
		executor?: HoldReader
		excludeReviewId?: string
		excludeAppointmentIds?: readonly string[]
	}
): Promise<{ starts: string[]; holds: BookedHold[] }> {
	const database = options?.executor ?? db
	const windowStart = new Date(fromMs - HOLD_LOOKBACK_MS)
	const windowEnd = new Date(toMs + HOLD_LOOKBACK_MS)
	const [appointmentRows, reviewRows, roomRows] = await Promise.all([
		database
			.select({
				id: appointments.id,
				scheduledAt: appointments.scheduledAt,
				durationMinutes: appointments.durationMinutes,
				appointmentPurpose: appointments.appointmentPurpose,
				status: appointments.status,
			})
			.from(appointments)
			.where(
				and(
					eq(appointments.enpUserId, enpId),
					gte(appointments.scheduledAt, windowStart),
					lt(appointments.scheduledAt, windowEnd),
					notInArray(appointments.status, [...RELEASED_APPOINTMENT_STATUSES])
				)
			),
		database
			.select({
				id: documentReviewRequests.id,
				status: documentReviewRequests.status,
				proposedSlots: documentReviewRequests.proposedSlots,
				quoteProposedSlots: documentReviewRequests.quoteProposedSlots,
				quoteScheduledAt: documentReviewRequests.quoteScheduledAt,
				quoteReviewerProposedSlot: documentReviewRequests.quoteReviewerProposedSlot,
				appointmentPurpose: documentReviewRequests.appointmentPurpose,
				quoteDurationMinutes: documentReviewRequests.quoteDurationMinutes,
				quoteAppointmentId: documentReviewRequests.quoteAppointmentId,
				approvedAppointmentId: documentReviewRequests.approvedAppointmentId,
			})
			.from(documentReviewRequests)
			.where(
				and(
					eq(documentReviewRequests.enpUserId, enpId),
					inArray(documentReviewRequests.status, [...OCCUPYING_REVIEW_STATUSES])
				)
			),
		database
			.select({
				appointmentId: sessionRooms.appointmentId,
				timeBlocksCharged: sessionRooms.timeBlocksCharged,
			})
			.from(sessionRooms)
			.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
			.where(
				and(
					eq(appointments.enpUserId, enpId),
					gte(appointments.scheduledAt, windowStart),
					lt(appointments.scheduledAt, windowEnd)
				)
			),
	])

	const excludeAppointmentIds = new Set(options?.excludeAppointmentIds ?? [])
	const excludeReviewIds = new Set<string>()
	if (options?.excludeReviewId) {
		excludeReviewIds.add(options.excludeReviewId)
		const own = reviewRows.find(row => row.id === options.excludeReviewId)
		if (own?.quoteAppointmentId) excludeAppointmentIds.add(own.quoteAppointmentId)
		if (own?.approvedAppointmentId) excludeAppointmentIds.add(own.approvedAppointmentId)
	}
	for (const row of reviewRows) {
		if (
			(row.quoteAppointmentId && excludeAppointmentIds.has(row.quoteAppointmentId)) ||
			(row.approvedAppointmentId && excludeAppointmentIds.has(row.approvedAppointmentId))
		) {
			excludeReviewIds.add(row.id)
		}
	}

	const extensionBlocks = new Map<string, number>()
	for (const room of roomRows) {
		extensionBlocks.set(
			room.appointmentId,
			Math.max(extensionBlocks.get(room.appointmentId) ?? 0, room.timeBlocksCharged ?? 0)
		)
	}

	const holds: BookedHold[] = []
	const starts: string[] = []
	const windowStartMs = windowStart.getTime()
	const windowEndMs = windowEnd.getTime()

	for (const row of appointmentRows) {
		if (!appointmentOccupiesSlot(row.status)) continue
		if (excludeAppointmentIds.has(row.id)) continue
		const startMs = row.scheduledAt instanceof Date ? row.scheduledAt.getTime() : NaN
		if (!Number.isFinite(startMs)) continue
		const hold = bookedHoldFor({
			start: new Date(startMs),
			purpose: row.appointmentPurpose,
			durationMinutes: row.durationMinutes,
			extensionBlocks: extensionBlocks.get(row.id) ?? 0,
		})
		if (!hold) continue
		if (startMs >= fromMs && startMs < toMs) starts.push(hold.start)
		holds.push(hold)
	}

	for (const row of reviewRows) {
		if (!reviewOccupiesSlot(row.status)) continue
		if (excludeReviewIds.has(row.id)) continue
		for (const iso of reviewHoldStarts(row)) {
			const startMs = Date.parse(iso)
			if (!Number.isFinite(startMs) || startMs < windowStartMs || startMs >= windowEndMs) continue
			const hold = bookedHoldFor({
				start: iso,
				purpose: row.appointmentPurpose as AppointmentPurpose,
				durationMinutes: row.quoteDurationMinutes,
			})
			if (!hold) continue
			if (startMs >= fromMs && startMs < toMs) starts.push(hold.start)
			holds.push(hold)
		}
	}

	return { starts, holds }
}
