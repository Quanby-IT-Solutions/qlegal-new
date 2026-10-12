import { inArray } from "drizzle-orm"

import type { DocumentReviewRequest } from "@repo/contracts"
import { documentReviewRequests, quicksignProjects } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { dateToIsoOrNull } from "@/utils/safe-timestamp"

type ActiveIenSigning = NonNullable<DocumentReviewRequest["activeIenSigning"]>

/** IEN QuickSign reviews: the active document's sign session once principal links were sent. */
export async function loadActiveIenSigningByReviewId(
	rows: Pick<
		typeof documentReviewRequests.$inferSelect,
		"id" | "status" | "approvedPath" | "activeQuicksignProjectId"
	>[]
): Promise<Map<string, ActiveIenSigning>> {
	const result = new Map<string, ActiveIenSigning>()
	const projectIdByReviewId = new Map<string, string>()
	for (const row of rows) {
		const projectId = row.activeQuicksignProjectId?.trim()
		if (row.status === "approved" && row.approvedPath === "quicksign" && projectId) {
			projectIdByReviewId.set(row.id, projectId)
		}
	}
	if (!projectIdByReviewId.size) return result

	const projects = await db
		.select({
			id: quicksignProjects.id,
			appointmentId: quicksignProjects.appointmentId,
			documentFileObjectId: quicksignProjects.documentFileObjectId,
			principalSigningInviteSentAt: quicksignProjects.principalSigningInviteSentAt,
			status: quicksignProjects.status,
		})
		.from(quicksignProjects)
		.where(inArray(quicksignProjects.id, [...new Set(projectIdByReviewId.values())]))
	const projectById = new Map(projects.map(p => [p.id, p]))

	for (const [reviewId, projectId] of projectIdByReviewId) {
		const project = projectById.get(projectId)
		if (!project || project.status === "completed") continue
		const appointmentId = project.appointmentId?.trim()
		const documentFileId = project.documentFileObjectId?.trim()
		const linksSentAt = dateToIsoOrNull(project.principalSigningInviteSentAt ?? null)
		if (!appointmentId || !documentFileId || !linksSentAt) continue
		result.set(reviewId, { appointmentId, documentFileId, linksSentAt })
	}
	return result
}
