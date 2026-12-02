import { and, asc, eq, inArray } from "drizzle-orm"

import {
	documentReviewRequestFiles,
	ienNotarialAttestations,
	quicksignProjects,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

type ReviewRow = {
	id: string
	status: string
	approvedPath: string | null
	clientUserId: string
	notarizationType: string | null
}

export type PendingIenAttestation = {
	appointmentId: string
	documentFileId: string
}

/**
 * A pre-signed uploader may still owe attestation after the ENP's QSign project has completed.
 * Keep that action available on the review page until the uploader has attested.
 */
export async function loadPendingIenAttestationByReviewId(
	rows: ReviewRow[],
	viewerUserId: string | null | undefined
): Promise<Map<string, PendingIenAttestation>> {
	const viewer = viewerUserId?.trim()
	if (!viewer) return new Map()

	const eligibleReviews = new Map<string, ReviewRow>()
	for (const row of rows) {
		if (
			row.status === "approved" &&
			row.approvedPath === "quicksign" &&
			row.clientUserId === viewer
		) {
			eligibleReviews.set(row.id, row)
		}
	}
	if (!eligibleReviews.size) return new Map()

	const linked = await db
		.select({
			reviewRequestId: documentReviewRequestFiles.reviewRequestId,
			notarizationType: documentReviewRequestFiles.notarizationType,
			removedAt: documentReviewRequestFiles.removedAt,
			projectId: quicksignProjects.id,
			appointmentId: quicksignProjects.appointmentId,
			documentFileId: quicksignProjects.documentFileObjectId,
			signingMode: quicksignProjects.signingMode,
			projectStatus: quicksignProjects.status,
			principalInviteSentAt: quicksignProjects.principalSigningInviteSentAt,
		})
		.from(documentReviewRequestFiles)
		.innerJoin(
			quicksignProjects,
			eq(quicksignProjects.id, documentReviewRequestFiles.quicksignProjectId)
		)
		.where(inArray(documentReviewRequestFiles.reviewRequestId, [...eligibleReviews.keys()]))
		.orderBy(asc(documentReviewRequestFiles.sortOrder), asc(documentReviewRequestFiles.createdAt))

	const candidates = linked.filter(row => {
		const review = eligibleReviews.get(row.reviewRequestId)
		return Boolean(
			review &&
			!row.removedAt &&
			row.signingMode === "pre_signed" &&
			row.projectStatus !== "cancelled" &&
			row.projectStatus !== "expired" &&
			row.principalInviteSentAt &&
			row.appointmentId?.trim() &&
			row.documentFileId?.trim() &&
			(row.notarizationType ?? review.notarizationType) !== "copy_certification"
		)
	})
	if (!candidates.length) return new Map()

	const attested = await db
		.select({ projectId: ienNotarialAttestations.quicksignProjectId })
		.from(ienNotarialAttestations)
		.where(
			and(
				inArray(
					ienNotarialAttestations.quicksignProjectId,
					[...new Set(candidates.map(row => row.projectId))]
				),
				eq(ienNotarialAttestations.role, "principal"),
				eq(ienNotarialAttestations.userId, viewer)
			)
		)
	const attestedProjectIds = new Set(attested.map(row => row.projectId))

	const result = new Map<string, PendingIenAttestation>()
	for (const row of candidates) {
		if (attestedProjectIds.has(row.projectId) || result.has(row.reviewRequestId)) continue
		const appointmentId = row.appointmentId?.trim()
		const documentFileId = row.documentFileId?.trim()
		if (!appointmentId || !documentFileId) continue
		result.set(row.reviewRequestId, { appointmentId, documentFileId })
	}
	return result
}
