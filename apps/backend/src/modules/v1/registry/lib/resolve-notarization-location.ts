import { inArray } from "drizzle-orm"

import { appointments } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import {
	loadEnpProfileAddresses,
	loadSessionLocationAddresses,
	loadUploadLocationRows,
	resolvePartyLocation,
	uploadLocationLookbackStart,
} from "@/modules/v1/sessions/lib/resolve-party-location"

function formatPhilippinesLocation(
	clientAddress: string | null,
	enpAddress: string | null
): string | null {
	if (!clientAddress && !enpAddress) return null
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
				? (resolvePartyLocation({
						sessionAddress: sessionAddresses.get(`${appt.id}:${userId}`),
						uploadRows: uploadRows.get(userId) ?? [],
						reference: appt.scheduledAt,
						profileAddress: withProfile ? (profileAddresses.get(userId) ?? null) : null,
					})?.address ?? null)
				: null
		const formatted = formatPhilippinesLocation(
			resolveFor(appt.clientUserId, false),
			resolveFor(appt.enpUserId, true)
		)
		if (formatted) result.set(appt.id, formatted)
	}

	return result
}
