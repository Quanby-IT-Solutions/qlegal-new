import { and, eq, or, sql } from "drizzle-orm"

import type { HybridParticipant } from "@repo/contracts"
import { documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/** Message shown when someone tries to change quote participants after payment. */
export const REVIEW_MANAGED_PARTICIPANTS_LOCKED_MESSAGE =
	"Participants are set on the quote and can no longer be changed."

/** The where clause shared by both lookups: a review with participants points at the appointment. */
export function reviewManagedAppointmentCondition(appointmentId: string) {
	return and(
		or(
			eq(documentReviewRequests.approvedAppointmentId, appointmentId),
			eq(documentReviewRequests.quoteAppointmentId, appointmentId)
		),
		sql`jsonb_array_length(${documentReviewRequests.hybridParticipants}) > 0`
	)
}

/**
 * The participants set on the hybrid quote review behind this appointment, or null when the
 * appointment is not review-managed. Those participants are fixed at payment.
 */
export async function loadReviewManagedParticipants(
	appointmentId: string
): Promise<HybridParticipant[] | null> {
	const [row] = await db
		.select({ participants: documentReviewRequests.hybridParticipants })
		.from(documentReviewRequests)
		.where(reviewManagedAppointmentCondition(appointmentId))
		.limit(1)
	if (!row) return null
	const participants = row.participants ?? []
	return participants.length > 0 ? participants : null
}

/**
 * True when the appointment came from a hybrid quote whose participants were set on the review.
 * Those participants are fixed at payment: no one can add, remove or change their role or mode.
 */
export async function isReviewManagedAppointment(appointmentId: string): Promise<boolean> {
	return (await loadReviewManagedParticipants(appointmentId)) !== null
}
