import { ORPCError } from "@orpc/server"
import { and, eq, inArray, isNotNull } from "drizzle-orm"

import { documentReviewRequestFiles, documentReviewRequests } from "@repo/db/schema"

import type { db } from "@/common/database/database.client"

/**
 * RON-129 — the originating ENP certifies a Certified True Copy alone, and only once the request
 * is approved and the ENP has confirmed payment (Paid / Ready for Certification).
 */

export const CTC_CERTIFY_BEFORE_PAYMENT_MESSAGE =
	"This Certified True Copy cannot be certified yet. It must be approved and its payment confirmed first."

type Reader = Pick<typeof db, "select">

/** Stages a CTC must be in for its QuickSign project to be sealed. */
export function ctcStageAllowsCertification(stage: string | null | undefined): boolean {
	return stage === "paid_ready"
}

/**
 * Refuses to seal a QuickSign project that certifies a CTC which is not Paid / Ready. Runs inside
 * the signing transaction, so a refusal rolls the whole seal back. Projects that are not a CTC
 * pass untouched.
 */
export async function assertCtcCertificationAllowed(
	reader: Reader,
	quicksignProjectIds: readonly string[]
): Promise<void> {
	if (quicksignProjectIds.length === 0) return
	const rows = await reader
		.select({ stage: documentReviewRequests.ctcStage })
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.where(
			and(
				inArray(documentReviewRequestFiles.quicksignProjectId, [...quicksignProjectIds]),
				isNotNull(documentReviewRequests.ctcStage)
			)
		)
	if (rows.some(row => !ctcStageAllowsCertification(row.stage))) {
		throw new ORPCError("BAD_REQUEST", { message: CTC_CERTIFY_BEFORE_PAYMENT_MESSAGE })
	}
}

/** A sealed CTC moves to Certified / Released (once); everything else stays as it is. */
export function ctcShouldRelease(args: {
	ctcStage: string | null | undefined
	notarizationComplete: boolean
}): boolean {
	return args.ctcStage === "paid_ready" && args.notarizationComplete
}
