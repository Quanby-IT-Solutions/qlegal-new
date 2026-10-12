import { and, eq, gt, inArray, lt, notInArray, sql } from "drizzle-orm"

import { appointments, documentReviewRequests } from "@repo/db/schema"

import type { db } from "@/common/database/database.client"

import { firstHeldClash, heldPeriods, type BusyPeriod } from "./enp-open-slots"

/** `db` or a transaction: only `select` is used. */
export type HeldPeriodsReader = Pick<typeof db, "select">

/**
 * The time a lawyer has already given away between `fromMs` and `toMs`, as busy intervals:
 * every live appointment for its full length, and every proposed slot of a request still
 * waiting on the lawyer or the client, for the request's length.
 */
export async function loadEnpHeldPeriods(
	reader: HeldPeriodsReader,
	enpId: string,
	fromMs: number,
	toMs: number
): Promise<BusyPeriod[]> {
	const from = new Date(fromMs)
	const to = new Date(toMs)
	const [appointmentRows, reviewRows] = await Promise.all([
		reader
			.select({
				scheduledAt: appointments.scheduledAt,
				durationMinutes: appointments.durationMinutes,
			})
			.from(appointments)
			.where(
				and(
					eq(appointments.enpUserId, enpId),
					lt(appointments.scheduledAt, to),
					// Started before the window but still running inside it. Bound as the UTC ISO
					// string, as drizzle binds the column itself: `pg` would send a bare Date in the
					// server's local offset, which a `timestamp` column silently drops.
					gt(
						sql`${appointments.scheduledAt} + (${appointments.durationMinutes} * interval '1 minute')`,
						from.toISOString()
					),
					notInArray(appointments.status, ["cancelled", "declined"])
				)
			),
		reader
			.select({
				proposedSlots: documentReviewRequests.proposedSlots,
				durationMinutes: documentReviewRequests.quoteDurationMinutes,
			})
			.from(documentReviewRequests)
			.where(
				and(
					eq(documentReviewRequests.enpUserId, enpId),
					inArray(documentReviewRequests.status, ["pending", "quote_sent"])
				)
			),
	])

	const held = heldPeriods([
		...appointmentRows.map(row => ({
			start: row.scheduledAt,
			durationMinutes: row.durationMinutes,
		})),
		...reviewRows.flatMap(row =>
			(Array.isArray(row.proposedSlots) ? row.proposedSlots : []).map(start => ({
				start,
				durationMinutes: row.durationMinutes,
			}))
		),
	])
	return held.filter(period => Date.parse(period.start) < toMs && Date.parse(period.end) > fromMs)
}

/**
 * The first proposed time whose whole length overlaps time the lawyer already gave away,
 * or null when every one is free. Run it under the lawyer's booking lock so two clients
 * choosing the same time at once cannot both pass.
 */
export async function findProposedSlotClash(
	reader: HeldPeriodsReader,
	enpId: string,
	proposedSlots: readonly string[],
	durationMinutes: number | null
): Promise<BusyPeriod | null> {
	const spans = heldPeriods(proposedSlots.map(start => ({ start, durationMinutes })))
	if (spans.length === 0) return null
	const fromMs = Math.min(...spans.map(span => Date.parse(span.start)))
	const toMs = Math.max(...spans.map(span => Date.parse(span.end)))
	return firstHeldClash(spans, await loadEnpHeldPeriods(reader, enpId, fromMs, toMs))
}
