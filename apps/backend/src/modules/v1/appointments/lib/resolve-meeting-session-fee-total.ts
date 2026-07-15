import { and, eq, isNull } from "drizzle-orm"

import { appointmentDocuments, fileObjects } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { resolveDocumentReviewQuoteNotarialFeePhp } from "./document-review-quote-session-fees"

/**
 * Notarial fee total for booking-quote / meeting payment.
 * Prefer staged appointment attachment fees; fall back to linked document-review quote fees.
 */
export async function resolveMeetingSessionFeeTotal(appointmentId: string): Promise<number> {
	const rows = await db
		.select({ feePhp: appointmentDocuments.feePhp })
		.from(appointmentDocuments)
		.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
		.where(
			and(
				eq(appointmentDocuments.appointmentId, appointmentId),
				eq(fileObjects.purpose, "appointment_attachment"),
				isNull(fileObjects.deletedAt)
			)
		)

	let total = 0
	for (const r of rows) {
		if (typeof r.feePhp === "number" && r.feePhp > 0) total += Math.floor(r.feePhp)
	}
	if (total > 0) return total

	return resolveDocumentReviewQuoteNotarialFeePhp(appointmentId)
}
