import { eq } from "drizzle-orm"

import { appointments } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

function computeCanStartForConfirmed(row: typeof appointments.$inferSelect, now: Date): boolean {
	const lead = env.APPOINTMENT_SESSION_LEAD_MINUTES
	const startMs = row.scheduledAt.getTime() - lead * 60_000
	const endMs = row.scheduledAt.getTime() + row.durationMinutes * 60_000
	const t = now.getTime()
	return t >= startMs && t < endMs
}

/**
 * When TLPE succeeds for a quote-stage meeting_session intent, confirm the appointment.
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
			canStart: computeCanStartForConfirmed(row, now),
			updatedAt: now,
		})
		.where(eq(appointments.id, appointmentId))

	emitUpdated(row.clientUserId, row.enpUserId)
	return true
}
