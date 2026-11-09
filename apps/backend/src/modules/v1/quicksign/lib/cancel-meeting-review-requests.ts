import { and, eq, inArray, or } from "drizzle-orm"

import { appointments, documentReviewRequests } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export type CancelledMeetingReview = {
	id: string
	clientUserId: string
	enpUserId: string | null
}

/**
 * Cancelling a REN/hybrid (meeting-path) booking must close the approved review
 * that launched it. Otherwise /appointments keeps the card "Scheduled" with
 * "REN meeting ready" and View details deep-links into the cancelled meeting.
 *
 * Mirrors {@link cancelIenReviewRequestsForProjects} for `approvedPath === "meeting"`.
 */
export async function cancelMeetingReviewRequestsForAppointment(
	appointmentIds: string | string[],
	opts: { reason?: string | null; now?: Date } = {}
): Promise<CancelledMeetingReview[]> {
	const ids = [
		...new Set((Array.isArray(appointmentIds) ? appointmentIds : [appointmentIds]).filter(Boolean)),
	]
	if (!ids.length) return []

	const reason = opts.reason?.trim()
	const now = opts.now ?? new Date()
	const rows = await db
		.update(documentReviewRequests)
		.set({
			status: "cancelled",
			...(reason ? { declineReason: reason } : {}),
			respondedAt: now,
			updatedAt: now,
		})
		.where(
			and(
				or(
					inArray(documentReviewRequests.approvedAppointmentId, ids),
					inArray(documentReviewRequests.quoteAppointmentId, ids)
				),
				eq(documentReviewRequests.approvedPath, "meeting"),
				eq(documentReviewRequests.status, "approved")
			)
		)
		.returning({
			id: documentReviewRequests.id,
			clientUserId: documentReviewRequests.clientUserId,
			enpUserId: documentReviewRequests.enpUserId,
		})
	return rows
}

/**
 * Heal approved meeting-path reviews whose linked appointment is already
 * cancelled/declined (orphans left by the pre-fix cancel path).
 *
 * When `reviewIds` is provided, only those rows are considered (cheap list/get heal).
 * Otherwise scans up to `limit` orphans globally.
 */
export async function healCancelledMeetingReviews(
	opts: { reason?: string | null; now?: Date; limit?: number; reviewIds?: string[] } = {}
): Promise<CancelledMeetingReview[]> {
	const now = opts.now ?? new Date()
	const reason = opts.reason?.trim() || "Linked appointment was cancelled"
	const reviewFilter =
		opts.reviewIds && opts.reviewIds.length > 0
			? inArray(documentReviewRequests.id, opts.reviewIds)
			: undefined

	const orphansQuery = db
		.select({
			id: documentReviewRequests.id,
			clientUserId: documentReviewRequests.clientUserId,
			enpUserId: documentReviewRequests.enpUserId,
		})
		.from(documentReviewRequests)
		.innerJoin(
			appointments,
			or(
				eq(documentReviewRequests.approvedAppointmentId, appointments.id),
				eq(documentReviewRequests.quoteAppointmentId, appointments.id)
			)
		)
		.where(
			and(
				eq(documentReviewRequests.status, "approved"),
				eq(documentReviewRequests.approvedPath, "meeting"),
				inArray(appointments.status, ["cancelled", "declined"]),
				reviewFilter
			)
		)

	const orphans = opts.reviewIds?.length
		? await orphansQuery
		: await orphansQuery.limit(opts.limit ?? 200)

	if (!orphans.length) return []

	const orphanIds = orphans.map(row => row.id)
	const rows = await db
		.update(documentReviewRequests)
		.set({
			status: "cancelled",
			declineReason: reason,
			respondedAt: now,
			updatedAt: now,
		})
		.where(
			and(
				inArray(documentReviewRequests.id, orphanIds),
				eq(documentReviewRequests.status, "approved"),
				eq(documentReviewRequests.approvedPath, "meeting")
			)
		)
		.returning({
			id: documentReviewRequests.id,
			clientUserId: documentReviewRequests.clientUserId,
			enpUserId: documentReviewRequests.enpUserId,
		})
	return rows
}
