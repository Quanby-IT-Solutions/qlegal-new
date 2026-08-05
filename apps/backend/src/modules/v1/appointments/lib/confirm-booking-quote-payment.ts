import { eq } from "drizzle-orm"

import { appointments, documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * When TLPE/wallet succeeds for a quote-stage meeting_session intent, confirm the appointment.
 * Instant booking: schedule starts now and the session is immediately startable.
 * No-op if the appointment is no longer awaiting acceptance.
 */
export async function tryConfirmAppointmentAfterOnlineBookingPayment(
	appointmentId: string,
	emitUpdated: (clientUserId: string, enpUserId: string) => void
): Promise<boolean> {
	const [row] = await db
		.select()
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	if (!row || row.status !== "quote_sent") return false

	const now = new Date()

	await db
		.update(appointments)
		.set({
			status: "confirmed",
			bookingPaymentMethod: "online",
			confirmedAt: now,
			scheduledAt: now,
			canStart: true,
			updatedAt: now,
		})
		.where(eq(appointments.id, appointmentId))

	await db
		.update(documentReviewRequests)
		.set({ quoteScheduledAt: now, updatedAt: now })
		.where(eq(documentReviewRequests.quoteAppointmentId, appointmentId))

	emitUpdated(row.clientUserId, row.enpUserId)
	return true
}
