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
	normalizeAvailabilityPatch,
	normalizeWeeklyAvailability,
	resolveAvailabilityDaysForRange,
	toLocalDateKey,
} from "./enp-availability"
import { ENP_OPEN_SLOT_DURATION_MINUTES, resolveEnpOpenSlotsTimeZone } from "./enp-open-slots"

function buildAvailabilityResult(input: {
	fromDate: string
	toDate: string
	timeZone: string
	savedDays: ReturnType<typeof normalizeAvailabilityMap>
	savedConsultationDays: ReturnType<typeof normalizeAvailabilityMap>
	consultationOpenConfigured: boolean
	weekly: ReturnType<typeof normalizeWeeklyAvailability>
	consultationWeekly: ReturnType<typeof normalizeWeeklyAvailability>
	configured: boolean
}): GetMyEnpAvailabilityResult {
	const weeklyForNotarization = input.weekly
	const weeklyForConsultation = input.consultationWeekly ?? input.weekly
	/** Match listEnpOpenSlots: reuse notarization date map until consultation days are saved. */
	const consultationSavedForEffective = input.consultationOpenConfigured
		? input.savedConsultationDays
		: input.savedDays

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
		effectiveDays: resolveAvailabilityDaysForRange({
			configured: true,
			saved: input.savedDays,
			fromDate: input.fromDate,
			toDate: input.toDate,
			weekly: weeklyForNotarization,
		}),
		effectiveConsultationDays: resolveAvailabilityDaysForRange({
			configured: true,
			saved: consultationSavedForEffective,
			fromDate: input.fromDate,
			toDate: input.toDate,
			weekly: weeklyForConsultation,
		}),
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
	const consultationOpenConfigured =
		enp.consultationOpenAvailabilityJson !== null &&
		enp.consultationOpenAvailabilityJson !== undefined
	const configured =
		weekly !== null ||
		consultationWeekly !== null ||
		(enp.openAvailabilityJson !== null && enp.openAvailabilityJson !== undefined) ||
		consultationOpenConfigured

	return buildAvailabilityResult({
		fromDate: input.fromDate,
		toDate: input.toDate,
		timeZone,
		savedDays: saved,
		savedConsultationDays: savedConsultation,
		consultationOpenConfigured,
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
		? mergeAvailabilityMaps(current, normalizeAvailabilityPatch(input.patch.days))
		: current
	const mergedConsultation = input.patch.consultationDays
		? mergeAvailabilityMaps(
				currentConsultation,
				normalizeAvailabilityPatch(input.patch.consultationDays)
			)
		: currentConsultation
	const weekly = input.patch.weekly
		? normalizeWeeklyAvailability(input.patch.weekly)
		: normalizeWeeklyAvailability(enp.weeklyAvailabilityJson)
	const consultationWeekly = input.patch.consultationWeekly
		? normalizeWeeklyAvailability(input.patch.consultationWeekly)
		: normalizeWeeklyAvailability(enp.consultationWeeklyAvailabilityJson)
	const consultationOpenConfigured =
		input.patch.consultationDays !== undefined ||
		(enp.consultationOpenAvailabilityJson !== null &&
			enp.consultationOpenAvailabilityJson !== undefined)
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
		consultationOpenConfigured,
		weekly,
		consultationWeekly,
		configured: true,
	})
}

export function availabilityDateRangeError(input: GetMyEnpAvailabilityInput): string | null {
	if (input.toDate < input.fromDate) return "toDate must be on or after fromDate"
	return null
}
