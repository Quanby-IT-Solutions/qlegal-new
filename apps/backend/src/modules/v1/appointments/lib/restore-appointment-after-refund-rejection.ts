import { eq } from "drizzle-orm"

import { appointments } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import { computeCanStart } from "./compute-can-start"

export type AppointmentStatusBeforeCancel = "pending" | "quote_sent" | "confirmed"

const RESTORABLE_STATUSES = new Set<AppointmentStatusBeforeCancel>([
	"pending",
	"quote_sent",
	"confirmed",
])

/** Put a client-cancelled appointment back when admin denies the refund request. */
export async function restoreAppointmentAfterRefundRejection(input: {
	appointmentId: string
	previousStatus: AppointmentStatusBeforeCancel | null
}): Promise<{
	appointmentId: string
	clientUserId: string
	enpUserId: string
	restoredStatus: AppointmentStatusBeforeCancel
} | null> {
	const previousStatus = input.previousStatus ?? "confirmed"
	if (!RESTORABLE_STATUSES.has(previousStatus)) return null

	const [row] = await db
		.select()
		.from(appointments)
		.where(eq(appointments.id, input.appointmentId))
		.limit(1)
	if (!row || row.status !== "cancelled") return null

	const now = new Date()
	const canStart =
		previousStatus === "confirmed"
			? computeCanStart({
					status: "confirmed",
					scheduledAt: row.scheduledAt,
					durationMinutes: row.durationMinutes,
					now,
					leadMinutes: env.APPOINTMENT_SESSION_LEAD_MINUTES,
				})
			: false

	await db
		.update(appointments)
		.set({
			status: previousStatus,
			canStart,
			canRejoin: false,
			updatedAt: now,
		})
		.where(eq(appointments.id, input.appointmentId))

	return {
		appointmentId: input.appointmentId,
		clientUserId: row.clientUserId,
		enpUserId: row.enpUserId,
		restoredStatus: previousStatus,
	}
}
