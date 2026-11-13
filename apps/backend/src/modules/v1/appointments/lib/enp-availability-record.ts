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
	explicitAvailabilityDaysForRange,
	mergeAvailabilityMaps,
	normalizeAvailabilityMap,
	normalizeWeeklyAvailability,
	toLocalDateKey,
} from "./enp-availability"
import { ENP_OPEN_SLOT_DURATION_MINUTES, resolveEnpOpenSlotsTimeZone } from "./enp-open-slots"

function buildAvailabilityResult(input: {
	fromDate: string
	toDate: string
	timeZone: string
	savedDays: ReturnType<typeof normalizeAvailabilityMap>
	savedConsultationDays: ReturnType<typeof normalizeAvailabilityMap>
	weekly: ReturnType<typeof normalizeWeeklyAvailability>
	consultationWeekly: ReturnType<typeof normalizeWeeklyAvailability>
	configured: boolean
}): GetMyEnpAvailabilityResult {
	return {
		configured: input.configured,
		timeZone: input.timeZone,
		slotDurationMinutes: ENP_OPEN_SLOT_DURATION_MINUTES,
		days: explicitAvailabilityDaysForRange(input.savedDays, input.fromDate, input.toDate),
		consultationDays: explicitAvailabilityDaysForRange(
			input.savedConsultationDays,
			input.fromDate,
			input.toDate
		),
		weekly: input.weekly ?? defaultWeeklyAvailability(),
		weeklyConfigured: input.weekly !== null,
		consultationWeekly:
			input.consultationWeekly ?? input.weekly ?? defaultWeeklyAvailability(),
		consultationWeeklyConfigured: input.consultationWeekly !== null,
	}
}

export async function readEnpAvailabilityRecord(input: {
	enpUserId: string
	fromDate: string
	toDate: string
	timeZone?: string | null
}): Promise<GetMyEnpAvailabilityResult | null> {
	const [enp] = await db
		.select({
			openAvailabilityJson: enpProfiles.openAvailabilityJson,
			consultationOpenAvailabilityJson: enpProfiles.consultationOpenAvailabilityJson,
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
	const saved = normalizeAvailabilityMap(enp.openAvailabilityJson)
	const savedConsultation = normalizeAvailabilityMap(enp.consultationOpenAvailabilityJson)
	const configured =
		weekly !== null ||
		consultationWeekly !== null ||
		(enp.openAvailabilityJson !== null && enp.openAvailabilityJson !== undefined) ||
		(enp.consultationOpenAvailabilityJson !== null &&
			enp.consultationOpenAvailabilityJson !== undefined)

	return buildAvailabilityResult({
		fromDate: input.fromDate,
		toDate: input.toDate,
		timeZone,
		savedDays: saved,
		savedConsultationDays: savedConsultation,
		weekly,
		consultationWeekly,
		configured,
	})
}

export async function writeEnpAvailabilityRecord(input: {
	enpUserId: string
	patch: UpdateMyEnpAvailability
	timeZone?: string | null
}): Promise<GetMyEnpAvailabilityResult | null> {
	const [enp] = await db
		.select({
			openAvailabilityJson: enpProfiles.openAvailabilityJson,
			consultationOpenAvailabilityJson: enpProfiles.consultationOpenAvailabilityJson,
			weeklyAvailabilityJson: enpProfiles.weeklyAvailabilityJson,
			consultationWeeklyAvailabilityJson: enpProfiles.consultationWeeklyAvailabilityJson,
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, input.enpUserId))
		.limit(1)
	if (!enp) return null

	const current = normalizeAvailabilityMap(enp.openAvailabilityJson)
	const currentConsultation = normalizeAvailabilityMap(enp.consultationOpenAvailabilityJson)
	const merged = input.patch.days
		? mergeAvailabilityMaps(current, normalizeAvailabilityMap(input.patch.days))
		: current
	const mergedConsultation = input.patch.consultationDays
		? mergeAvailabilityMaps(
				currentConsultation,
				normalizeAvailabilityMap(input.patch.consultationDays)
			)
		: currentConsultation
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
			...(input.patch.days ? { openAvailabilityJson: merged } : {}),
			...(input.patch.consultationDays
				? { consultationOpenAvailabilityJson: mergedConsultation }
				: {}),
			...(input.patch.weekly ? { weeklyAvailabilityJson: weekly } : {}),
			...(input.patch.consultationWeekly
				? { consultationWeeklyAvailabilityJson: consultationWeekly }
				: {}),
			updatedAt: now,
		})
		.where(eq(enpProfiles.userId, input.enpUserId))

	const dateKeys = [
		...Object.keys(input.patch.days ?? {}),
		...Object.keys(input.patch.consultationDays ?? {}),
	].toSorted()
	const fromDate = dateKeys[0] ?? toLocalDateKey(new Date())
	const toDate = dateKeys[dateKeys.length - 1] ?? fromDate
	const timeZone = resolveEnpOpenSlotsTimeZone(input.timeZone)

	return buildAvailabilityResult({
		fromDate,
		toDate,
		timeZone,
		savedDays: merged,
		savedConsultationDays: mergedConsultation,
		weekly,
		consultationWeekly,
		configured: true,
	})
}

export function availabilityDateRangeError(input: GetMyEnpAvailabilityInput): string | null {
	if (input.toDate < input.fromDate) return "toDate must be on or after fromDate"
	return null
}
