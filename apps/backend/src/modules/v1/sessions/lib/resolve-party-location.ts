import { and, desc, eq, gte, inArray } from "drizzle-orm"

import { auditEvents, enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { UPLOAD_LOCATION_AUDIT_EVENT } from "./upload-location-guard"

/**
 * One place that decides where a party was during a notarization, for the registry SC column 10
 * ("location of parties") and the DocOnChain jurat stamp ("ENP session location").
 *
 * Order, first hit wins:
 *   1. `session`: the allowed `session_location_verify` audit row for that appointment and user.
 *      The lobby, IEN and QuickSign background capture all write it.
 *   2. `upload`: the user's most recent allowed `upload_location_verify` audit row, but only when it
 *      is recent enough relative to the session (see {@link UPLOAD_LOCATION_FALLBACK_MAX_AGE_DAYS}).
 *   3. `profile`: the ENP profile `cityProvince` (ENP only; clients have no profile address).
 *
 * Presence and anchor rows store coordinates only, with no address, so they are not a tier here.
 */
export const SESSION_LOCATION_AUDIT_EVENT = "session_location_verify"

/**
 * How far before the session an upload location may be and still describe where the party was.
 * Seven days covers a client who uploads the document during the week before the appointment; an
 * older fix says too little about where they are on the day, so it is ignored.
 */
export const UPLOAD_LOCATION_FALLBACK_MAX_AGE_DAYS = 7

/** An upload location verified after the session day started cannot say where they were during it. */
export const UPLOAD_LOCATION_FALLBACK_GRACE_AFTER_HOURS = 24

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

export type PartyLocationSource = "session" | "upload" | "profile"

export interface ResolvedPartyLocation {
	address: string
	source: PartyLocationSource
}

export interface LocationAuditRow {
	payload: unknown
	occurredAt: Date
}

interface LocationAuditPayload {
	allowed?: boolean
	details?: { formattedAddress?: string | null } | null
}

/** The geocoded address of an allowed audit payload, or null for blocked or address-less rows. */
export function addressFromLocationAudit(payload: unknown): string | null {
	const record = payload as LocationAuditPayload | null
	if (!record || record.allowed !== true) return null
	const address = record.details?.formattedAddress?.trim()
	return address || null
}

/**
 * The newest allowed upload audit address inside
 * `[reference - maxAgeDays, reference + grace]`; stale and future rows are ignored.
 */
export function pickRecentUploadAddress(
	rows: readonly LocationAuditRow[],
	reference: Date,
	maxAgeDays = UPLOAD_LOCATION_FALLBACK_MAX_AGE_DAYS
): string | null {
	const earliest = reference.getTime() - maxAgeDays * DAY_MS
	const latest = reference.getTime() + UPLOAD_LOCATION_FALLBACK_GRACE_AFTER_HOURS * HOUR_MS
	const inWindow = rows
		.filter(row => {
			const at = row.occurredAt.getTime()
			return at >= earliest && at <= latest
		})
		.sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
	for (const row of inWindow) {
		const address = addressFromLocationAudit(row.payload)
		if (address) return address
	}
	return null
}

const TRAILING_PUNCTUATION = /[\s.,;:!]+$/
const ENDS_WITH_PHILIPPINES = /\bphilippines$/i
const TRAILING_COUNTRY = /[\s,]+philippines$/i

/** True when the value already names the country last (case-insensitive, ignoring trailing punctuation). */
export function endsWithPhilippines(value: string): boolean {
	return ENDS_WITH_PHILIPPINES.test(value.replace(TRAILING_PUNCTUATION, ""))
}

/**
 * Drops EVERY trailing ", Philippines" (any casing, any trailing punctuation or whitespace) and keeps
 * the rest as written. A value that is only "Philippines" is returned as is.
 */
export function stripTrailingPhilippines(value: string): string {
	let current = value.trim().replace(TRAILING_PUNCTUATION, "")
	for (;;) {
		const next = current.replace(TRAILING_COUNTRY, "").replace(TRAILING_PUNCTUATION, "")
		if (!next || next === current) break
		current = next
	}
	return current || value.trim()
}

/**
 * The ENP profile address: the profile's city/province with ", Philippines" appended, unless the value
 * already ends with the country (so it never doubles).
 */
export function profileAddressFromCityProvince(cityProvince: string | null | undefined) {
	const trimmed = cityProvince?.trim()
	if (!trimmed) return null
	return endsWithPhilippines(trimmed) ? trimmed : `${trimmed}, Philippines`
}

/** Pure tier selection, so the order and the recency window are unit-testable without a DB. */
export function resolvePartyLocation(args: {
	sessionAddress: string | null | undefined
	uploadRows: readonly LocationAuditRow[]
	/** When the session happened (appointment time, or signing time). */
	reference: Date
	profileAddress?: string | null
}): ResolvedPartyLocation | null {
	const sessionAddress = args.sessionAddress?.trim()
	if (sessionAddress) return { address: sessionAddress, source: "session" }

	const uploadAddress = pickRecentUploadAddress(args.uploadRows, args.reference)
	if (uploadAddress) return { address: uploadAddress, source: "upload" }

	const profileAddress = args.profileAddress?.trim()
	if (profileAddress) return { address: profileAddress, source: "profile" }

	return null
}

/** Latest allowed session address per `${appointmentId}:${userId}`. */
export async function loadSessionLocationAddresses(
	appointmentIds: string[]
): Promise<Map<string, string>> {
	const result = new Map<string, string>()
	if (!appointmentIds.length) return result

	const rows = await db
		.select({
			targetId: auditEvents.targetId,
			actorUserId: auditEvents.actorUserId,
			payload: auditEvents.payload,
		})
		.from(auditEvents)
		.where(
			and(
				eq(auditEvents.eventType, SESSION_LOCATION_AUDIT_EVENT),
				inArray(auditEvents.targetId, appointmentIds)
			)
		)
		.orderBy(desc(auditEvents.occurredAt))

	for (const row of rows) {
		if (!row.targetId || !row.actorUserId) continue
		const payload = row.payload as { appointmentId?: string } | null
		if (payload?.appointmentId && payload.appointmentId !== row.targetId) continue
		const address = addressFromLocationAudit(row.payload)
		if (!address) continue
		const key = `${row.targetId}:${row.actorUserId}`
		if (!result.has(key)) result.set(key, address)
	}
	return result
}

/** Upload audit rows per user from `since` on; the window itself is applied by the picker. */
export async function loadUploadLocationRows(
	userIds: string[],
	since: Date
): Promise<Map<string, LocationAuditRow[]>> {
	const result = new Map<string, LocationAuditRow[]>()
	if (!userIds.length) return result

	const rows = await db
		.select({
			actorUserId: auditEvents.actorUserId,
			payload: auditEvents.payload,
			occurredAt: auditEvents.occurredAt,
		})
		.from(auditEvents)
		.where(
			and(
				eq(auditEvents.eventType, UPLOAD_LOCATION_AUDIT_EVENT),
				inArray(auditEvents.actorUserId, userIds),
				gte(auditEvents.occurredAt, since)
			)
		)
		.orderBy(desc(auditEvents.occurredAt))

	for (const row of rows) {
		if (!row.actorUserId) continue
		const list = result.get(row.actorUserId) ?? []
		list.push({ payload: row.payload, occurredAt: row.occurredAt })
		result.set(row.actorUserId, list)
	}
	return result
}

export function uploadLocationLookbackStart(references: readonly Date[]): Date {
	const earliest = Math.min(...references.map(d => d.getTime()))
	return new Date(earliest - UPLOAD_LOCATION_FALLBACK_MAX_AGE_DAYS * DAY_MS)
}

/** ENP profile address per user id. */
export async function loadEnpProfileAddresses(userIds: string[]): Promise<Map<string, string>> {
	const result = new Map<string, string>()
	if (!userIds.length) return result
	const rows = await db
		.select({ userId: enpProfiles.userId, cityProvince: enpProfiles.cityProvince })
		.from(enpProfiles)
		.where(inArray(enpProfiles.userId, userIds))
	for (const row of rows) {
		const address = profileAddressFromCityProvince(row.cityProvince)
		if (address) result.set(row.userId, address)
	}
	return result
}
