import { ORPCError } from "@orpc/server"
import { eq, sql } from "drizzle-orm"

import { enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { loadBookedHoldsForOpenSlots } from "./consultation-slot-holds"
import {
	effectiveAvailabilityForOpenSlots,
	normalizeAvailabilityMap,
	normalizeWeeklyAvailability,
	resolveOpenSlotSchedule,
	toDateKeyInTimeZone,
} from "./enp-availability"
import {
	ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE,
	ENP_OPEN_SLOTS_MAX_DAYS,
	resolveEnpOpenSlotsTimeZone,
	type BookedHold,
} from "./enp-open-slots"
import {
	bookedHoldFor,
	conflictingHold,
	formatEnpSlotTakenMessage,
	suggestAlternativeSlots,
	type AppointmentPurpose,
} from "./enp-slot-occupancy"

type SlotExecutor = Pick<typeof db, "select" | "execute">

export type EnpSlotClaim = {
	start: string | Date
	purpose?: AppointmentPurpose | null
	durationMinutes?: number | null
	extensionBlocks?: number | null
}

/**
 * Serialize slot claims for one ENP until the surrounding transaction commits.
 * Two overlapping creates cannot both observe a free slot.
 */
export async function lockEnpSlotOccupancy(
	executor: Pick<typeof db, "execute">,
	enpUserId: string
): Promise<void> {
	await executor.execute(
		sql`select pg_advisory_xact_lock(hashtext(${`enp-slot-occupancy:${enpUserId}`}))`
	)
}

export async function withEnpSlotOccupancyLock<T>(
	enpUserId: string,
	run: (tx: typeof db) => Promise<T>
): Promise<T> {
	return db.transaction(async tx => {
		await lockEnpSlotOccupancy(tx, enpUserId)
		return run(tx as typeof db)
	})
}

export async function assertEnpSlotsAvailable(input: {
	executor?: SlotExecutor
	enpUserId: string
	slots: readonly EnpSlotClaim[]
	excludeReviewId?: string
	excludeAppointmentIds?: readonly string[]
	nowMs?: number
	timeZone?: string
}): Promise<void> {
	const candidates: Array<{ hold: BookedHold; purpose: AppointmentPurpose }> = []
	for (const slot of input.slots) {
		const hold = bookedHoldFor(slot)
		if (!hold) {
			throw new ORPCError("BAD_REQUEST", { message: "Invalid schedule time" })
		}
		candidates.push({
			hold,
			purpose: slot.purpose === "consultation" ? "consultation" : "notarization",
		})
	}
	if (candidates.length === 0) return

	const startMs = candidates.map(item => Date.parse(item.hold.start))
	const fromMs = Math.min(...startMs)
	const toMs = Math.max(...startMs) + 60_000
	const executor = input.executor ?? db
	const { holds } = await loadBookedHoldsForOpenSlots(input.enpUserId, fromMs, toMs, {
		executor,
		excludeReviewId: input.excludeReviewId,
		excludeAppointmentIds: input.excludeAppointmentIds,
	})

	const conflict = candidates
		.map(item => ({ ...item, taken: conflictingHold(item.hold, holds) }))
		.find(item => item.taken)
	if (!conflict?.taken) return

	const timeZone = resolveEnpOpenSlotsTimeZone(input.timeZone ?? ENP_OPEN_SLOTS_DEFAULT_TIME_ZONE)
	const alternatives = await suggestAlternatives({
		executor,
		enpUserId: input.enpUserId,
		purpose: conflict.purpose,
		candidate: conflict.hold,
		holds,
		nowMs: input.nowMs ?? Date.now(),
		timeZone,
	})
	throw new ORPCError("CONFLICT", {
		message: formatEnpSlotTakenMessage(alternatives, timeZone),
		data: { alternatives },
	})
}

async function suggestAlternatives(input: {
	executor: SlotExecutor
	enpUserId: string
	purpose: AppointmentPurpose
	candidate: BookedHold
	holds: BookedHold[]
	nowMs: number
	timeZone: string
}): Promise<string[]> {
	const purpose = input.purpose
	const [profile] = await input.executor
		.select({
			openAvailabilityJson: enpProfiles.openAvailabilityJson,
			weeklyAvailabilityJson: enpProfiles.weeklyAvailabilityJson,
			consultationWeeklyAvailabilityJson: enpProfiles.consultationWeeklyAvailabilityJson,
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, input.enpUserId))
		.limit(1)

	const schedule = resolveOpenSlotSchedule({
		purpose,
		openAvailabilityJson: profile?.openAvailabilityJson,
		weeklyAvailabilityJson: profile?.weeklyAvailabilityJson,
		consultationWeeklyAvailabilityJson: profile?.consultationWeeklyAvailabilityJson,
	})
	const saved = normalizeAvailabilityMap(schedule.openAvailabilityJson)
	const weekly = normalizeWeeklyAvailability(schedule.weeklyAvailabilityJson)
	const configured =
		weekly !== null ||
		(schedule.openAvailabilityJson !== null && schedule.openAvailabilityJson !== undefined)
	const fromMs = input.nowMs
	const toMs = fromMs + ENP_OPEN_SLOTS_MAX_DAYS * 24 * 60 * 60_000
	const fromDateKey = toDateKeyInTimeZone(new Date(fromMs), input.timeZone)
	const toDateKey = toDateKeyInTimeZone(new Date(toMs - 1), input.timeZone)

	return suggestAlternativeSlots({
		nowMs: input.nowMs,
		timeZone: input.timeZone,
		candidate: input.candidate,
		holds: input.holds,
		availableByDate: configured
			? effectiveAvailabilityForOpenSlots(saved, fromDateKey, toDateKey, weekly)
			: null,
	})
}
