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

/** RON-223: a CTC quoted with eDST needs its BIR eDST transaction details before the seal. */
export const CTC_EDST_DETAILS_REQUIRED_MESSAGE =
	"Record the BIR eDST transaction details in View Details before certifying this copy."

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

/**
 * RON-223: true while a CTC quoted with eDST (stamps on its file) has no complete BIR receipt
 * (transaction number, payment date, ATC code). CTCs quoted before eDST was required carry no
 * stamps and are never blocked, so they keep certifying (and may print eDST EXEMPT).
 */
export function ctcEdstDetailsMissing(row: {
	edstCount: number | null
	edstTransactionNo: string | null
	edstPaidAt: Date | null
	edstAtcCode: string | null
}): boolean {
	if ((row.edstCount ?? 0) <= 0) return false
	return !(row.edstTransactionNo?.trim() && row.edstPaidAt && row.edstAtcCode?.trim())
}

/** Stages a CTC must be in for its QuickSign project to be sealed. */
export function ctcStageAllowsCertification(stage: string | null | undefined): boolean {
	return stage === "paid_ready"
}

/**
 * Refuses to seal a QuickSign project that certifies a CTC which is not Paid / Ready, or whose
 * quoted eDST has no recorded BIR details (RON-223). Runs inside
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
			edstCount: documentReviewRequestFiles.edstCount,
			edstTransactionNo: documentReviewRequestFiles.edstTransactionNo,
			edstPaidAt: documentReviewRequestFiles.edstPaidAt,
			edstAtcCode: documentReviewRequestFiles.edstAtcCode,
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
	// RON-223: the eDST paid on the quote prints on the seal, so its BIR details come first.
	if (rows.some(row => ctcEdstDetailsMissing(row))) {
		throw new ORPCError("BAD_REQUEST", { message: CTC_EDST_DETAILS_REQUIRED_MESSAGE })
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
