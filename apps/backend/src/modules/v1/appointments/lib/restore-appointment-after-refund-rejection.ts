import { eq } from "drizzle-orm"

import { appointments } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

export type AppointmentStatusBeforeCancel = "pending" | "quote_sent" | "confirmed"

const RESTORABLE_STATUSES = new Set<AppointmentStatusBeforeCancel>([
	"pending",
	"quote_sent",
	"confirmed",
])

function computeCanStartForConfirmed(row: typeof appointments.$inferSelect, now: Date): boolean {
	const lead = env.APPOINTMENT_SESSION_LEAD_MINUTES
	const startMs = row.scheduledAt.getTime() - lead * 60_000
	const endMs = row.scheduledAt.getTime() + row.durationMinutes * 60_000
	const t = now.getTime()
	return t >= startMs && t < endMs
}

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
	const canStart = previousStatus === "confirmed" ? computeCanStartForConfirmed(row, now) : false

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
