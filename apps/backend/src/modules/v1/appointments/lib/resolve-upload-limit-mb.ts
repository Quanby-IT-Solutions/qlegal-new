import { eq, or } from "drizzle-orm"

import { documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * Upload cap chosen on the document review linked to this appointment (the quote staging
 * appointment or the approved session). Null when there is no linked review.
 */
export async function resolveUploadLimitMbForAppointment(
	appointmentId: string
): Promise<number | null> {
	const [row] = await db
		.select({ uploadLimitMb: documentReviewRequests.uploadLimitMb })
		.from(documentReviewRequests)
		.where(
			or(
				eq(documentReviewRequests.quoteAppointmentId, appointmentId),
				eq(documentReviewRequests.approvedAppointmentId, appointmentId)
			)
		)
		.limit(1)
	return row?.uploadLimitMb ?? null
}
