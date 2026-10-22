import { eq } from "drizzle-orm"

import type {
	GetMyEnpAvailabilityInput,
	GetMyEnpAvailabilityResult,
	UpdateMyEnpAvailability,
} from "@repo/contracts"
import { enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	defaultWeeklyAvailability,
	mergeAvailabilityMaps,
	normalizeAvailabilityMap,
	normalizeWeeklyAvailability,
	resolveAvailabilityDaysForRange,
	toLocalDateKey,
} from "./enp-availability"
import { ENP_OPEN_SLOT_DURATION_MINUTES, resolveEnpOpenSlotsTimeZone } from "./enp-open-slots"

export async function readEnpAvailabilityRecord(input: {
	enpUserId: string
	fromDate: string
	toDate: string
	timeZone?: string | null
}): Promise<GetMyEnpAvailabilityResult | null> {
	const [enp] = await db
		.select({
			openAvailabilityJson: enpProfiles.openAvailabilityJson,
			weeklyAvailabilityJson: enpProfiles.weeklyAvailabilityJson,
			consultationWeeklyAvailabilityJson: enpProfiles.consultationWeeklyAvailabilityJson,
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, input.enpUserId))
		.limit(1)
	if (!enp) return null

	const timeZone = resolveEnpOpenSlotsTimeZone(input.timeZone)
	const weekly = normalizeWeeklyAvailability(enp.weeklyAvailabilityJson)
	const consultationWeekly = normalizeWeeklyAvailability(enp.consultationWeeklyAvailabilityJson)
	const configured =
		weekly !== null ||
		(enp.openAvailabilityJson !== null && enp.openAvailabilityJson !== undefined)
	const saved = normalizeAvailabilityMap(enp.openAvailabilityJson)

	return {
		configured,
		timeZone,
		slotDurationMinutes: ENP_OPEN_SLOT_DURATION_MINUTES,
		days: resolveAvailabilityDaysForRange({
			configured,
			saved,
			fromDate: input.fromDate,
			toDate: input.toDate,
			weekly,
		}),
		weekly: weekly ?? defaultWeeklyAvailability(),
		weeklyConfigured: weekly !== null,
		consultationWeekly: consultationWeekly ?? weekly ?? defaultWeeklyAvailability(),
		consultationWeeklyConfigured: consultationWeekly !== null,
	}
}

export async function writeEnpAvailabilityRecord(input: {
	enpUserId: string
	patch: UpdateMyEnpAvailability
	timeZone?: string | null
}): Promise<GetMyEnpAvailabilityResult | null> {
	const [enp] = await db
		.select({
			openAvailabilityJson: enpProfiles.openAvailabilityJson,
			weeklyAvailabilityJson: enpProfiles.weeklyAvailabilityJson,
			consultationWeeklyAvailabilityJson: enpProfiles.consultationWeeklyAvailabilityJson,
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, input.enpUserId))
		.limit(1)
	if (!enp) return null

	const current = normalizeAvailabilityMap(enp.openAvailabilityJson)
	const merged = input.patch.days
		? mergeAvailabilityMaps(current, normalizeAvailabilityMap(input.patch.days))
		: current
	const weekly = input.patch.weekly
		? normalizeWeeklyAvailability(input.patch.weekly)
		: normalizeWeeklyAvailability(enp.weeklyAvailabilityJson)
	const consultationWeekly = input.patch.consultationWeekly
		? normalizeWeeklyAvailability(input.patch.consultationWeekly)
		: normalizeWeeklyAvailability(enp.consultationWeeklyAvailabilityJson)
	const now = new Date()
	await db
		.update(enpProfiles)
		.set({
			openAvailabilityJson: merged,
			...(input.patch.weekly ? { weeklyAvailabilityJson: weekly } : {}),
			...(input.patch.consultationWeekly
				? { consultationWeeklyAvailabilityJson: consultationWeekly }
				: {}),
			updatedAt: now,
		})
		.where(eq(enpProfiles.userId, input.enpUserId))

	const dateKeys = Object.keys(input.patch.days ?? {}).toSorted()
	const fromDate = dateKeys[0] ?? toLocalDateKey(new Date())
	const toDate = dateKeys[dateKeys.length - 1] ?? fromDate
	const timeZone = resolveEnpOpenSlotsTimeZone(input.timeZone)

	return {
		configured: true,
		timeZone,
		slotDurationMinutes: ENP_OPEN_SLOT_DURATION_MINUTES,
		days: resolveAvailabilityDaysForRange({
			configured: true,
			saved: merged,
			fromDate,
			toDate,
			weekly,
		}),
		weekly: weekly ?? defaultWeeklyAvailability(),
		weeklyConfigured: weekly !== null,
		consultationWeekly: consultationWeekly ?? weekly ?? defaultWeeklyAvailability(),
		consultationWeeklyConfigured: consultationWeekly !== null,
	}
}

export function availabilityDateRangeError(input: GetMyEnpAvailabilityInput): string | null {
	if (input.toDate < input.fromDate) return "toDate must be on or after fromDate"
	return null
}
