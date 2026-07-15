import { and, eq } from "drizzle-orm"

import { appointments, documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { normalizeQuoteProposedSlots } from "./quote-proposed-slots"

export type DocumentReviewQuoteFinalizeEmitter = (
	clientUserId: string,
	enpUserId: string | null,
	payload: { reviewRequestId: string; status: "approved"; appointmentId?: string }
) => void

/** REN only: after staging quote appointment confirms, mark the review approved. */
export async function tryFinalizeDocumentReviewAfterQuotePayment(
	appointmentId: string,
	emitUpdated: DocumentReviewQuoteFinalizeEmitter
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
		.select({ status: appointments.status })
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	if (!apt || apt.status !== "confirmed") return false
	if (review.sessionMode !== "remote") return false

	/** Multi-slot quotes need the client's chosen time locked (`quoteScheduledAt`) before auto-approve. */
	const offered = normalizeQuoteProposedSlots(review.quoteProposedSlots)
	if (offered.length > 1 && !review.quoteScheduledAt) {
		return false
	}

	const now = new Date()
	if (review.quoteScheduledAt) {
		await db
			.update(appointments)
			.set({ scheduledAt: review.quoteScheduledAt, updatedAt: now })
			.where(eq(appointments.id, appointmentId))
	}

	await db
		.update(documentReviewRequests)
		.set({
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: appointmentId,
			respondedAt: now,
			updatedAt: now,
		})
		.where(eq(documentReviewRequests.id, review.id))

	emitUpdated(review.clientUserId, review.enpUserId, {
		reviewRequestId: review.id,
		status: "approved",
		appointmentId,
	})
	return true
}
