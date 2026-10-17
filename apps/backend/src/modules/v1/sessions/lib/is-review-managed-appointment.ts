import { and, eq, or, sql } from "drizzle-orm"

import { documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/** Message shown when someone tries to change quote participants after payment. */
export const REVIEW_MANAGED_PARTICIPANTS_LOCKED_MESSAGE =
	"Participants are set on the quote and can no longer be changed."

/**
 * True when the appointment came from a hybrid quote whose participants were set on the review.
 * Those participants are fixed at payment: no one can add, remove or change their role or mode.
 */
export async function isReviewManagedAppointment(appointmentId: string): Promise<boolean> {
	const [row] = await db
		.select({ id: documentReviewRequests.id })
		.from(documentReviewRequests)
		.where(
			and(
				or(
					eq(documentReviewRequests.approvedAppointmentId, appointmentId),
					eq(documentReviewRequests.quoteAppointmentId, appointmentId)
				),
				sql`jsonb_array_length(${documentReviewRequests.hybridParticipants}) > 0`
			)
		)
		.limit(1)
	return Boolean(row)
}
