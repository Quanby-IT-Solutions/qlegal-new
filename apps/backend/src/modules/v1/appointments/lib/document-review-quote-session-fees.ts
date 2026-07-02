import { eq } from "drizzle-orm"

import { documentReviewRequestFiles, documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export function sumReviewFileNotarialFees(files: { feePhp: number | null }[]): number {
	let total = 0
	for (const file of files) {
		if (typeof file.feePhp === "number" && file.feePhp > 0) {
			total += Math.floor(file.feePhp)
		}
	}
	return total
}

/**
 * IEN document-review quote appointments are payment shells without staged PDFs.
 * Session fees come from the linked review request until QuickSign finalizes.
 */
export async function resolveDocumentReviewQuoteNotarialFeePhp(
	appointmentId: string
): Promise<number> {
	const [review] = await db
		.select({ id: documentReviewRequests.id })
		.from(documentReviewRequests)
		.where(eq(documentReviewRequests.quoteAppointmentId, appointmentId))
		.limit(1)
	if (!review) return 0

	const files = await db
		.select({ feePhp: documentReviewRequestFiles.feePhp })
		.from(documentReviewRequestFiles)
		.where(eq(documentReviewRequestFiles.reviewRequestId, review.id))

	return sumReviewFileNotarialFees(files)
}
