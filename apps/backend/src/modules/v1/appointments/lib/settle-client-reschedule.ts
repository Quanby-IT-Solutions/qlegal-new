import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import {
	appointmentDocuments,
	appointments,
	documentReviewRequests,
	type paymentIntents,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

type IntentRow = typeof paymentIntents.$inferSelect

export type ClientRescheduleMetadata = {
	kind: "client_reschedule"
	appointmentId: string
	scheduledAt: string
	rescheduleKey: string
	enpUserId: string
}

type Slot = { role: "enp" | "principal" | "witness"; scheduledAt: string }

export function readClientRescheduleMetadata(metadata: unknown): ClientRescheduleMetadata | null {
	if (!metadata || typeof metadata !== "object") return null
	const row = metadata as Record<string, unknown>
	if (row.kind !== "client_reschedule") return null
	if (typeof row.appointmentId !== "string" || typeof row.scheduledAt !== "string") return null
	if (typeof row.rescheduleKey !== "string" || typeof row.enpUserId !== "string") return null
	return {
		kind: "client_reschedule",
		appointmentId: row.appointmentId,
		scheduledAt: row.scheduledAt,
		rescheduleKey: row.rescheduleKey,
		enpUserId: row.enpUserId,
	}
}

export function clientRescheduleKey(appointmentId: string, scheduledAtIso: string): string {
	return `client:${appointmentId}:${scheduledAtIso}`
}

/** Move the appointment to the stored time. A repeat of the same time does not write again. */
export async function applyClientRescheduleSchedule(input: {
	appointmentId: string
	scheduledAt: Date
}): Promise<{ wasLive: boolean; changed: boolean }> {
	const [row] = await db
		.select()
		.from(appointments)
		.where(eq(appointments.id, input.appointmentId))
		.limit(1)
	if (!row) {
		throw new ORPCError("NOT_FOUND", { message: `Appointment ${input.appointmentId} not found` })
	}
	if (row.scheduledAt.getTime() === input.scheduledAt.getTime()) {
		return { wasLive: false, changed: false }
	}
	const delta = input.scheduledAt.getTime() - row.scheduledAt.getTime()
	const slots: Slot[] = ((row.sessionSignerSlots ?? []) as Slot[]).map(slot => ({
		...slot,
		scheduledAt: new Date(new Date(slot.scheduledAt).getTime() + delta).toISOString(),
	}))
	const now = new Date()
	const wasLive = row.status === "in_session"
	const nextStatus = wasLive ? ("confirmed" as const) : row.status
	await db.transaction(async tx => {
		await tx
			.update(appointments)
			.set({
				scheduledAt: input.scheduledAt,
				...(slots.length > 0 ? { sessionSignerSlots: slots } : {}),
				status: nextStatus,
				...(wasLive ? { canRejoin: false } : {}),
				rescheduledAt: now,
				updatedAt: now,
			})
			.where(eq(appointments.id, input.appointmentId))
		if (slots.length > 0) {
			await tx
				.update(appointmentDocuments)
				.set({ sessionSignerSlots: slots })
				.where(eq(appointmentDocuments.appointmentId, input.appointmentId))
		}
		await tx
			.update(documentReviewRequests)
			.set({ quoteScheduledAt: input.scheduledAt, updatedAt: now })
			.where(eq(documentReviewRequests.approvedAppointmentId, input.appointmentId))
	})
	return { wasLive, changed: true }
}

export async function settleClientReschedulePayment(
	tokens: {
		chargeEnpRescheduleToken: (input: {
			userId: string
			appointmentId: string
			rescheduleKey: string
			audience?: "enp" | "client"
		}) => Promise<unknown>
	},
	intent: Pick<IntentRow, "purpose" | "appointmentId" | "metadata">
): Promise<boolean> {
	if (intent.purpose !== "reschedule_fee") return false
	const meta = readClientRescheduleMetadata(intent.metadata)
	const appointmentId = intent.appointmentId ?? meta?.appointmentId
	if (!meta || !appointmentId) return false
	const scheduledAt = new Date(meta.scheduledAt)
	if (Number.isNaN(scheduledAt.getTime())) {
		throw new ORPCError("BAD_REQUEST", { message: "The reschedule payment has no schedule" })
	}
	await tokens.chargeEnpRescheduleToken({
		userId: meta.enpUserId,
		appointmentId,
		rescheduleKey: meta.rescheduleKey,
		audience: "client",
	})
	await applyClientRescheduleSchedule({ appointmentId, scheduledAt })
	return true
}
