import { and, asc, eq, inArray } from "drizzle-orm"

import {
	documentReviewRequestFiles,
	documentReviewRequests,
	meetingEnbSignatureRequests,
	quicksignProjects,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * First appointment on an approved IEN review where the viewer still has a pending
 * electronic notarial book (ENB) confirmation — used for the in-app Sign / Confirm CTA.
 */
export async function loadPendingEnbSignAppointmentByReviewId(
	rows: Pick<
		typeof documentReviewRequests.$inferSelect,
		"id" | "status" | "approvedPath"
	>[],
	viewerUserId: string | null | undefined
): Promise<Map<string, string>> {
	const result = new Map<string, string>()
	const trimmedViewer = viewerUserId?.trim()
	if (!trimmedViewer) return result

	const reviewIds = rows
		.filter(row => row.status === "approved" && row.approvedPath === "quicksign")
		.map(row => row.id)
	if (!reviewIds.length) return result

	const linked = await db
		.select({
			reviewRequestId: documentReviewRequestFiles.reviewRequestId,
			appointmentId: quicksignProjects.appointmentId,
		})
		.from(documentReviewRequestFiles)
		.innerJoin(
			quicksignProjects,
			eq(quicksignProjects.id, documentReviewRequestFiles.quicksignProjectId)
		)
		.where(inArray(documentReviewRequestFiles.reviewRequestId, reviewIds))
		.orderBy(asc(documentReviewRequestFiles.sortOrder), asc(documentReviewRequestFiles.createdAt))

	const appointmentIdsByReview = new Map<string, string[]>()
	const allAppointmentIds = new Set<string>()
	for (const row of linked) {
		const appointmentId = row.appointmentId?.trim()
		if (!appointmentId) continue
		allAppointmentIds.add(appointmentId)
		const bucket = appointmentIdsByReview.get(row.reviewRequestId) ?? []
		if (!bucket.includes(appointmentId)) bucket.push(appointmentId)
		appointmentIdsByReview.set(row.reviewRequestId, bucket)
	}
	if (!allAppointmentIds.size) return result

	const pending = await db
		.select({
			appointmentId: meetingEnbSignatureRequests.appointmentId,
		})
		.from(meetingEnbSignatureRequests)
		.where(
			and(
				inArray(meetingEnbSignatureRequests.appointmentId, [...allAppointmentIds]),
				eq(meetingEnbSignatureRequests.signerUserId, trimmedViewer),
				eq(meetingEnbSignatureRequests.status, "pending")
			)
		)
		.orderBy(asc(meetingEnbSignatureRequests.createdAt))

	const pendingAppointmentIds = new Set(
		pending.map(row => row.appointmentId?.trim()).filter((id): id is string => Boolean(id))
	)
	if (!pendingAppointmentIds.size) return result

	for (const [reviewId, appointmentIds] of appointmentIdsByReview) {
		const match = appointmentIds.find(id => pendingAppointmentIds.has(id))
		if (match) result.set(reviewId, match)
	}
	return result
}
