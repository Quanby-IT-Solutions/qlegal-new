import { ORPCError } from "@orpc/server"
import { and, eq, inArray, isNotNull } from "drizzle-orm"

import { documentReviewRequestFiles, documentReviewRequests, fileObjects } from "@repo/db/schema"

import type { db } from "@/common/database/database.client"

/**
 * RON-129 — the originating ENP certifies a Certified True Copy alone, and only once the request
 * is approved and the ENP has confirmed payment (Paid / Ready for Certification).
 */

export const CTC_CERTIFY_BEFORE_PAYMENT_MESSAGE =
	"This Certified True Copy cannot be certified yet. It must be approved and its payment confirmed first."

/** RON-150: a CTC's file is the server-made ENB copy and never changes. */
export const CTC_SOURCE_COPY_LOCKED_MESSAGE =
	"This Certified True Copy is made from the ENB record. Its copy can't be replaced, versioned or removed."

export const CTC_SOURCE_COPY_MISMATCH_MESSAGE =
	"This Certified True Copy can't be certified: its file is not the copy taken from the ENB record."

type Reader = Pick<typeof db, "select">

/**
 * RON-150: true only when the file being certified is the pinned ENB copy (same file object and
 * same sha256). A CTC with no pin fails closed.
 */
export function ctcSourceCopyMatches(row: {
	fileObjectId: string | null
	fileSha256: string | null
	pinnedFileObjectId: string | null
	pinnedSha256: string | null
}): boolean {
	if (!row.pinnedFileObjectId || !row.pinnedSha256) return false
	return row.fileObjectId === row.pinnedFileObjectId && row.fileSha256 === row.pinnedSha256
}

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
		.select({
			stage: documentReviewRequests.ctcStage,
			fileObjectId: documentReviewRequestFiles.fileObjectId,
			fileSha256: fileObjects.sha256,
			pinnedFileObjectId: documentReviewRequests.ctcSourceFileObjectId,
			pinnedSha256: documentReviewRequests.ctcSourceSha256,
		})
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.leftJoin(fileObjects, eq(fileObjects.id, documentReviewRequestFiles.fileObjectId))
		.where(
			and(
				inArray(documentReviewRequestFiles.quicksignProjectId, [...quicksignProjectIds]),
				isNotNull(documentReviewRequests.ctcStage)
			)
		)
	if (rows.some(row => !ctcStageAllowsCertification(row.stage))) {
		throw new ORPCError("BAD_REQUEST", { message: CTC_CERTIFY_BEFORE_PAYMENT_MESSAGE })
	}
	// RON-150: only the server-made ENB copy may be certified. Runs inside the seal transaction,
	// so a refusal rolls the seal back.
	if (rows.some(row => !ctcSourceCopyMatches(row))) {
		throw new ORPCError("BAD_REQUEST", { message: CTC_SOURCE_COPY_MISMATCH_MESSAGE })
	}
}

/** RON-150: throws when a file-mutating endpoint targets a Certified True Copy. */
export function assertNotCtcSourceCopy(row: { ctcStage: string | null | undefined }): void {
	if (row.ctcStage) {
		throw new ORPCError("BAD_REQUEST", { message: CTC_SOURCE_COPY_LOCKED_MESSAGE })
	}
}

/** A sealed CTC moves to Certified / Released (once); everything else stays as it is. */
export function ctcShouldRelease(args: {
	ctcStage: string | null | undefined
	notarizationComplete: boolean
}): boolean {
	return args.ctcStage === "paid_ready" && args.notarizationComplete
}
