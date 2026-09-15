import { eq } from "drizzle-orm"

import { appointments } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import { computeCanStart } from "./compute-can-start"

/**
 * When TLPE/wallet succeeds for a quote-stage meeting_session intent, confirm the appointment.
 * Keeps the quoted/signer schedule (does not force "now") and sets canStart from that window.
 * No-op if the appointment is no longer awaiting acceptance.
 */
export async function tryConfirmAppointmentAfterOnlineBookingPayment(
	appointmentId: string,
	emitUpdated: (clientUserId: string, enpUserId: string) => void,
	onConfirmed?: (appointmentId: string) => void | Promise<void>
): Promise<boolean> {
	const [row] = await db
		.select()
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	if (!row || row.status !== "quote_sent") return false

	const now = new Date()
	const scheduledAt = row.scheduledAt
	const canStart = computeCanStart({
		status: "confirmed",
		scheduledAt,
		durationMinutes: row.durationMinutes,
		now,
		leadMinutes: env.APPOINTMENT_SESSION_LEAD_MINUTES,
	})

	await db
		.update(appointments)
		.set({
			status: "confirmed",
			bookingPaymentMethod: "online",
			confirmedAt: now,
			canStart,
			updatedAt: now,
		})
		.where(eq(appointments.id, appointmentId))

	emitUpdated(row.clientUserId, row.enpUserId)
	if (onConfirmed) await onConfirmed(appointmentId)
	return true
}
