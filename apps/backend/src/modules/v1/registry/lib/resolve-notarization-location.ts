import { inArray } from "drizzle-orm"

import { appointments } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import {
	loadEnpProfileAddresses,
	loadSessionLocationAddresses,
	loadUploadLocationRows,
	resolvePartyLocation,
	uploadLocationLookbackStart,
	type PartyLocationSource,
} from "@/modules/v1/sessions/lib/resolve-party-location"

/**
 * The column 10 label when the only location known is the ENP's profile address (no captured
 * session or upload location for either party): `Within the Philippines (ENP: Makati)`. A trailing
 * ", Philippines" on the profile address is dropped so the country is not said twice. Owner-approved
 * wording; this is the only place it lives.
 */
export function formatEnpProfileOnlyLocation(enpProfileAddress: string): string {
	const city = enpProfileAddress.replace(/[\s,]*\bPhilippines\s*$/i, "").trim()
	return `Within the Philippines (ENP: ${city || enpProfileAddress.trim()})`
}

/** Column 10 text for the resolved client and ENP addresses (null when neither is known). */
export function formatPhilippinesLocation(
	clientAddress: string | null,
	enpAddress: string | null,
	enpSource?: PartyLocationSource | null
): string | null {
	if (!clientAddress && !enpAddress) return null
	if (!clientAddress && enpAddress && enpSource === "profile") {
		return formatEnpProfileOnlyLocation(enpAddress)
	}
	if (clientAddress && enpAddress) {
		if (clientAddress === enpAddress) return `Within the Philippines (${clientAddress})`
		return `Within the Philippines — Principal: ${clientAddress}; ENP: ${enpAddress}`
	}
	return `Within the Philippines (${clientAddress ?? enpAddress})`
}

/**
 * Resolves SC col. 10 (location of parties) per appointment, for the client and the ENP, in the
 * shared order from `resolve-party-location`: the session location captured for the appointment,
 * else the party's recent upload location, else (ENP only) the ENP profile address.
 */
export async function resolveNotarizationLocationsForAppointments(
	appointmentIds: string[]
): Promise<Map<string, string>> {
	const uniqueIds = [...new Set(appointmentIds.filter(Boolean))]
	if (!uniqueIds.length) return new Map()

	const apptRows = await db
		.select({
			id: appointments.id,
			clientUserId: appointments.clientUserId,
			enpUserId: appointments.enpUserId,
			scheduledAt: appointments.scheduledAt,
		})
		.from(appointments)
		.where(inArray(appointments.id, uniqueIds))

	if (!apptRows.length) return new Map()

	const userIds = [
		...new Set(apptRows.flatMap(a => [a.clientUserId, a.enpUserId]).filter(Boolean)),
	] as string[]
	const [sessionAddresses, uploadRows, profileAddresses] = await Promise.all([
		loadSessionLocationAddresses(apptRows.map(a => a.id)),
		loadUploadLocationRows(userIds, uploadLocationLookbackStart(apptRows.map(a => a.scheduledAt))),
		loadEnpProfileAddresses(userIds),
	])

	const result = new Map<string, string>()
	for (const appt of apptRows) {
		const resolveFor = (userId: string | null, withProfile: boolean) =>
			userId
				? resolvePartyLocation({
						sessionAddress: sessionAddresses.get(`${appt.id}:${userId}`),
						uploadRows: uploadRows.get(userId) ?? [],
						reference: appt.scheduledAt,
						profileAddress: withProfile ? (profileAddresses.get(userId) ?? null) : null,
					})
				: null
		const client = resolveFor(appt.clientUserId, false)
		const enp = resolveFor(appt.enpUserId, true)
		const formatted = formatPhilippinesLocation(
			client?.address ?? null,
			enp?.address ?? null,
			enp?.source
		)
		if (formatted) result.set(appt.id, formatted)
	}

	return result
}
