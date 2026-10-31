import { asc, eq, inArray } from "drizzle-orm"

import type { DocumentReviewRequest } from "@repo/contracts"
import {
	documentReviewRequestFiles,
	documentReviewRequests,
	quicksignProjects,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { dateToIsoOrNull } from "@/utils/safe-timestamp"

type ActiveIenSigning = NonNullable<DocumentReviewRequest["activeIenSigning"]>

interface IenSigningCandidate {
	appointmentId: string | null
	documentFileObjectId: string | null
	principalSigningInviteSentAt: Date | null
	status: string
}

function toActiveIenSigning(project: IenSigningCandidate): ActiveIenSigning | null {
	if (project.status === "completed") return null
	const appointmentId = project.appointmentId?.trim()
	const documentFileId = project.documentFileObjectId?.trim()
	const linksSentAt = dateToIsoOrNull(project.principalSigningInviteSentAt ?? null)
	if (!appointmentId || !documentFileId || !linksSentAt) return null
	return { appointmentId, documentFileId, linksSentAt }
}

/**
 * IEN QuickSign reviews: the active document's sign session once principal links were sent.
 * Multi-document reviews scan every linked project in document order, so "Start IEN" moves to
 * the next pending document once an earlier one completes instead of staying disabled.
 */
export async function loadActiveIenSigningByReviewId(
	rows: Pick<
		typeof documentReviewRequests.$inferSelect,
		"id" | "status" | "approvedPath" | "activeQuicksignProjectId"
	>[]
): Promise<Map<string, ActiveIenSigning>> {
	const result = new Map<string, ActiveIenSigning>()
	const reviewIds: string[] = []
	const fallbackProjectIdByReviewId = new Map<string, string>()
	for (const row of rows) {
		if (row.status !== "approved" || row.approvedPath !== "quicksign") continue
		reviewIds.push(row.id)
		const projectId = row.activeQuicksignProjectId?.trim()
		if (projectId) fallbackProjectIdByReviewId.set(row.id, projectId)
	}
	if (!reviewIds.length) return result

	const linkedProjects = await db
		.select({
			reviewRequestId: documentReviewRequestFiles.reviewRequestId,
			appointmentId: quicksignProjects.appointmentId,
			documentFileObjectId: quicksignProjects.documentFileObjectId,
			principalSigningInviteSentAt: quicksignProjects.principalSigningInviteSentAt,
			status: quicksignProjects.status,
		})
		.from(documentReviewRequestFiles)
		.innerJoin(
			quicksignProjects,
			eq(quicksignProjects.id, documentReviewRequestFiles.quicksignProjectId)
		)
		.where(inArray(documentReviewRequestFiles.reviewRequestId, reviewIds))
		.orderBy(asc(documentReviewRequestFiles.sortOrder), asc(documentReviewRequestFiles.createdAt))

	for (const project of linkedProjects) {
		if (result.has(project.reviewRequestId)) continue
		const active = toActiveIenSigning(project)
		if (active) result.set(project.reviewRequestId, active)
	}

	// Reviews without file-linked projects keep the old single-project behavior.
	const fallbackLookups = [...fallbackProjectIdByReviewId].filter(
		([reviewId]) => !result.has(reviewId)
	)
	if (!fallbackLookups.length) return result

	const fallbackProjects = await db
		.select({
			id: quicksignProjects.id,
			appointmentId: quicksignProjects.appointmentId,
			documentFileObjectId: quicksignProjects.documentFileObjectId,
			principalSigningInviteSentAt: quicksignProjects.principalSigningInviteSentAt,
			status: quicksignProjects.status,
		})
		.from(quicksignProjects)
		.where(
			inArray(quicksignProjects.id, [...new Set(fallbackLookups.map(([, projectId]) => projectId))])
		)
	const fallbackById = new Map(fallbackProjects.map(p => [p.id, p]))

	for (const [reviewId, projectId] of fallbackLookups) {
		const project = fallbackById.get(projectId)
		if (!project) continue
		const active = toActiveIenSigning(project)
		if (active) result.set(reviewId, active)
	}
	return result
}
