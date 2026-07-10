import { desc, eq, or } from "drizzle-orm"

import { documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export async function loadReviewRequestTitleForAppointment(
	appointmentId: string
): Promise<string | null> {
	const [row] = await db
		.select({ title: documentReviewRequests.title })
		.from(documentReviewRequests)
		.where(
			or(
				eq(documentReviewRequests.approvedAppointmentId, appointmentId),
				eq(documentReviewRequests.quoteAppointmentId, appointmentId)
			)
		)
		.orderBy(desc(documentReviewRequests.updatedAt))
		.limit(1)

	const title = row?.title?.trim()
	return title && title.length > 0 ? title : null
}
