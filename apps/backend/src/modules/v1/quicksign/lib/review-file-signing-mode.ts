import { and, eq, inArray } from "drizzle-orm"

import type { SigningMode } from "@repo/contracts"
import { documentReviewRequestFiles, documentReviewRequests, fileObjects } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { activeReviewFileSql } from "@/modules/v1/document-review-requests/lib/active-review-file"

/**
 * Signing mode for one meeting file. A review can mix pre-signed and unsigned
 * instruments, so the review-level mode is not used when those files disagree.
 */
export async function reviewFileSigningModeForAppointmentFile(
	appointmentId: string,
	fileObjectId: string
): Promise<{ mode: SigningMode | null; mixed: boolean }> {
	const files = await db
		.select({
			fileObjectId: documentReviewRequestFiles.fileObjectId,
			signingMode: documentReviewRequestFiles.signingMode,
		})
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.where(
			and(eq(documentReviewRequests.approvedAppointmentId, appointmentId), activeReviewFileSql())
		)

	if (files.length === 0) return { mode: null, mixed: false }

	const unique = new Set(files.map(file => file.signingMode))
	const mixed = unique.size > 1
	const [target] = await db
		.select({ sha256: fileObjects.sha256 })
		.from(fileObjects)
		.where(eq(fileObjects.id, fileObjectId))
		.limit(1)

	if (target?.sha256) {
		const sources = await db
			.select({ id: fileObjects.id, sha256: fileObjects.sha256 })
			.from(fileObjects)
			.where(
				inArray(
					fileObjects.id,
					files.map(file => file.fileObjectId)
				)
			)
		const match = files.find(file => {
			const source = sources.find(row => row.id === file.fileObjectId)
			return source?.sha256 && source.sha256 === target.sha256
		})
		if (match?.signingMode === "pre_signed" || match?.signingMode === "live") {
			return { mode: match.signingMode, mixed }
		}
	}

	if (!mixed) {
		const only = files[0]?.signingMode
		return { mode: only === "pre_signed" || only === "live" ? only : null, mixed: false }
	}

	return { mode: null, mixed: true }
}
