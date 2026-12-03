import { and, eq, isNotNull } from "drizzle-orm"

import { documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/** Linked Certified True Copy review for a quote appointment shell, if any. */
export async function findCtcReviewForQuoteAppointment(appointmentId: string): Promise<{
	id: string
	ctcStage: NonNullable<(typeof documentReviewRequests.$inferSelect)["ctcStage"]>
	enpUserId: string | null
} | null> {
	const [row] = await db
		.select({
			id: documentReviewRequests.id,
			ctcStage: documentReviewRequests.ctcStage,
			enpUserId: documentReviewRequests.enpUserId,
		})
		.from(documentReviewRequests)
		.where(
			and(
				eq(documentReviewRequests.quoteAppointmentId, appointmentId),
				isNotNull(documentReviewRequests.ctcStage)
			)
		)
		.limit(1)
	if (!row?.ctcStage) return null
	return { id: row.id, ctcStage: row.ctcStage, enpUserId: row.enpUserId }
}

export function isCtcQuoteAppointmentLinked(
	row: { ctcStage: string | null } | null | undefined
): boolean {
	return Boolean(row?.ctcStage)
}
