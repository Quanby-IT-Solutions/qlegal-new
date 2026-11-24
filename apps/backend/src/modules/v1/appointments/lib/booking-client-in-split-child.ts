import { eq } from "drizzle-orm"

import { resolveSplitBookingClientChildId, type SessionSignerSlot } from "@repo/contracts"
import { appointments } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * Split REN children all carry the booking client as `clientUserId`, but the booking client
 * only signs in the first principal child. Other children belong to invited guests.
 */
export async function bookingClientBelongsToMeeting(apt: {
	id: string
	parentAppointmentId: string | null
}): Promise<boolean> {
	if (!apt.parentAppointmentId) return true

	const [[parent], siblings] = await Promise.all([
		db
			.select({ sessionSignerSlots: appointments.sessionSignerSlots })
			.from(appointments)
			.where(eq(appointments.id, apt.parentAppointmentId))
			.limit(1),
		db
			.select({ id: appointments.id, sessionSignerSlots: appointments.sessionSignerSlots })
			.from(appointments)
			.where(eq(appointments.parentAppointmentId, apt.parentAppointmentId)),
	])

	const bookingChildId = resolveSplitBookingClientChildId(
		(parent?.sessionSignerSlots ?? []) as SessionSignerSlot[],
		siblings.map(s => ({
			id: s.id,
			sessionSignerSlots: (s.sessionSignerSlots ?? []) as SessionSignerSlot[],
		}))
	)
	return bookingChildId === apt.id
}
