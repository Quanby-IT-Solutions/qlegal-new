import { and, eq } from "drizzle-orm"

import { documentReviewRequestFiles, documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { activeReviewFileSql } from "@/modules/v1/document-review-requests/lib/active-review-file"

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
 * Consultation quotes with no files use `quoteFeePhp` on the review row.
 */
export async function resolveDocumentReviewQuoteNotarialFeePhp(
	appointmentId: string
): Promise<number> {
	const [review] = await db
		.select({ id: documentReviewRequests.id, quoteFeePhp: documentReviewRequests.quoteFeePhp })
		.from(documentReviewRequests)
		.where(eq(documentReviewRequests.quoteAppointmentId, appointmentId))
		.limit(1)
	if (!review) return 0

	const files = await db
		.select({ feePhp: documentReviewRequestFiles.feePhp })
		.from(documentReviewRequestFiles)
		.where(and(eq(documentReviewRequestFiles.reviewRequestId, review.id), activeReviewFileSql()))

	const fromFiles = sumReviewFileNotarialFees(files)
	if (fromFiles > 0) return fromFiles
	return typeof review.quoteFeePhp === "number" && review.quoteFeePhp > 0
		? Math.floor(review.quoteFeePhp)
		: 0
}
