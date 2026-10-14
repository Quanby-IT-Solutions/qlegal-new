import { and, eq } from "drizzle-orm"

import { CONSULTATION_DEFAULT_DURATION_MINUTES } from "@repo/contracts"
import { appointments, documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { computeCanStart } from "@/modules/v1/appointments/lib/compute-can-start"

import { resolveQuoteAppointmentPlaceholderSlot } from "./quote-proposed-slots"
import { resolveReviewSessionSignerSlots } from "./session-signer-slots"

export type DocumentReviewQuoteFinalizeEmitter = (
	clientUserId: string,
	enpUserId: string | null,
	payload: { reviewRequestId: string; status: "approved"; appointmentId?: string }
) => void

export type DocumentReviewQuoteFinalizeHooks = {
	/**
	 * Optional QuickSign bootstrap after the meeting is ready.
	 * Callers that can reach DocumentReviewRequestsService should wire this.
	 */
	bootstrapQuicksignMeetings?: (args: {
		reviewId: string
		parentAppointmentId: string
	}) => Promise<void>
}

/**
 * REN and hybrid: after staging quote appointment confirms, mark the review approved.
 * Signers with different schedules share this one meeting and document; each signer
 * may only join during their own slot window.
 */
export async function tryFinalizeDocumentReviewAfterQuotePayment(
	appointmentId: string,
	emitUpdated: DocumentReviewQuoteFinalizeEmitter,
	hooks?: DocumentReviewQuoteFinalizeHooks
): Promise<boolean> {
	const [review] = await db
		.select()
		.from(documentReviewRequests)
		.where(
			and(
				eq(documentReviewRequests.quoteAppointmentId, appointmentId),
				eq(documentReviewRequests.status, "quote_sent")
			)
		)
		.limit(1)
	if (!review) return false

	const [apt] = await db
		.select({
			status: appointments.status,
			scheduledAt: appointments.scheduledAt,
			durationMinutes: appointments.durationMinutes,
		})
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	if (!apt || apt.status !== "confirmed") return false
	if (review.sessionMode !== "remote" && review.sessionMode !== "hybrid") return false

	const now = new Date()
	const scheduledAt = resolveQuoteAppointmentPlaceholderSlot(review)
	const durationMinutes =
		review.quoteDurationMinutes ??
		apt.durationMinutes ??
		((review.appointmentPurpose ?? "notarization") === "consultation"
			? CONSULTATION_DEFAULT_DURATION_MINUTES
			: 60)
	const slots = resolveReviewSessionSignerSlots({
		sessionSignerSlots: review.sessionSignerSlots,
		sessionSignerRoles: review.sessionSignerRoles,
		fallbackScheduledAt: scheduledAt.toISOString(),
	})

	const canStart = computeCanStart({
		status: "confirmed",
		scheduledAt,
		durationMinutes,
		now,
		leadMinutes: env.APPOINTMENT_SESSION_LEAD_MINUTES,
	})

	await db
		.update(appointments)
		.set({
			scheduledAt,
			canStart,
			sessionSignerSlots: slots,
			sessionSignerRoles: slots.map(slot => slot.role),
			expectedSessionSignerCount: slots.length,
			updatedAt: now,
		})
		.where(eq(appointments.id, appointmentId))

	await db
		.update(documentReviewRequests)
		.set({
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: appointmentId,
			quoteScheduledAt: scheduledAt,
			respondedAt: now,
			updatedAt: now,
		})
		.where(eq(documentReviewRequests.id, review.id))

	if (hooks?.bootstrapQuicksignMeetings) {
		await hooks.bootstrapQuicksignMeetings({
			reviewId: review.id,
			parentAppointmentId: appointmentId,
		})
	}

	emitUpdated(review.clientUserId, review.enpUserId, {
		reviewRequestId: review.id,
		status: "approved",
		appointmentId,
	})
	return true
}
