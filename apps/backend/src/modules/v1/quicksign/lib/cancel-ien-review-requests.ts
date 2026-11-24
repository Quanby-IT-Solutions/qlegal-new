import { and, eq, inArray, or } from "drizzle-orm"

import { documentReviewRequestFiles, documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * Cancelling an IEN booking or its QuickSign project must also close the approved
 * review request that launched it. Otherwise /appointments keeps the review card
 * "Approved" with "Open IEN session", which then GETs the cancelled project (409).
 *
 * Call this BEFORE file links (`document_review_request_files.quicksign_project_id`) are cleared.
 */
export async function cancelIenReviewRequestsForProjects(
	projectIds: string[],
	opts: { reason?: string | null; now?: Date; appointmentId?: string } = {}
): Promise<string[]> {
	const ids = [...new Set(projectIds.filter(Boolean))]
	if (!ids.length && !opts.appointmentId) return []
	const byProject = ids.length
		? [
				inArray(documentReviewRequests.activeQuicksignProjectId, ids),
				inArray(
					documentReviewRequests.id,
					db
						.select({ id: documentReviewRequestFiles.reviewRequestId })
						.from(documentReviewRequestFiles)
						.where(inArray(documentReviewRequestFiles.quicksignProjectId, ids))
				),
			]
		: []
	const byAppointment = opts.appointmentId
		? [
				eq(documentReviewRequests.approvedAppointmentId, opts.appointmentId),
				eq(documentReviewRequests.quoteAppointmentId, opts.appointmentId),
			]
		: []
	const reason = opts.reason?.trim()
	const rows = await db
		.update(documentReviewRequests)
		.set({
			status: "cancelled",
			activeQuicksignProjectId: null,
			...(reason ? { declineReason: reason } : {}),
			updatedAt: opts.now ?? new Date(),
		})
		.where(
			and(
				or(...byProject, ...byAppointment),
				eq(documentReviewRequests.approvedPath, "quicksign"),
				eq(documentReviewRequests.status, "approved")
			)
		)
		.returning({ id: documentReviewRequests.id })
	return rows.map(r => r.id)
}
