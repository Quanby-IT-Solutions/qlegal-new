import { and, eq, or } from "drizzle-orm"

import {
	appointments,
	documentReviewRequestFiles,
	documentReviewRequests,
	quicksignProjects,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { isReviewQueueQuicksignProjectSealed } from "./ien-review-queue-project-sealed"

export type ReviewQueueQuicksignProjectRow = {
	fileObjectId: string
	projectId: string | null
	status: string | null
	completedAt: Date | null
	notarizedFileObjectId: string | null
	signingProvider: string | null
	sealedAt: Date | null
}

export { isReviewQueueQuicksignProjectSealed }

/**
 * Resolve the document-review request that owns this IEN booking / shared QuickSign appointment.
 */
export async function resolveReviewRequestIdForAppointment(
	appointmentId: string
): Promise<string | null> {
	const [byBooking] = await db
		.select({ id: documentReviewRequests.id })
		.from(documentReviewRequests)
		.where(
			or(
				eq(documentReviewRequests.approvedAppointmentId, appointmentId),
				eq(documentReviewRequests.quoteAppointmentId, appointmentId)
			)
		)
		.limit(1)
	if (byBooking?.id) return byBooking.id

	const [byProject] = await db
		.select({ reviewRequestId: documentReviewRequestFiles.reviewRequestId })
		.from(quicksignProjects)
		.innerJoin(
			documentReviewRequestFiles,
			eq(documentReviewRequestFiles.quicksignProjectId, quicksignProjects.id)
		)
		.where(eq(quicksignProjects.appointmentId, appointmentId))
		.limit(1)
	return byProject?.reviewRequestId ?? null
}

/** Every review-queue file (with optional QuickSign project) for this appointment's review. */
export async function listReviewQueueQuicksignProjectsForAppointment(
	appointmentId: string
): Promise<ReviewQueueQuicksignProjectRow[]> {
	const reviewRequestId = await resolveReviewRequestIdForAppointment(appointmentId)
	if (!reviewRequestId) return []

	const rows = await db
		.select({
			fileObjectId: documentReviewRequestFiles.fileObjectId,
			projectId: quicksignProjects.id,
			status: quicksignProjects.status,
			completedAt: quicksignProjects.completedAt,
			notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
			signingProvider: quicksignProjects.signingProvider,
			sealedAt: quicksignProjects.sealedAt,
		})
		.from(documentReviewRequestFiles)
		.leftJoin(
			quicksignProjects,
			eq(quicksignProjects.id, documentReviewRequestFiles.quicksignProjectId)
		)
		.where(eq(documentReviewRequestFiles.reviewRequestId, reviewRequestId))

	return rows.map(r => ({
		fileObjectId: r.fileObjectId,
		projectId: r.projectId,
		status: r.status,
		completedAt: r.completedAt,
		notarizedFileObjectId: r.notarizedFileObjectId,
		signingProvider: r.signingProvider,
		sealedAt: r.sealedAt,
	}))
}

function isReviewQueueFileSealed(row: ReviewQueueQuicksignProjectRow): boolean {
	if (!row.projectId) return false
	return isReviewQueueQuicksignProjectSealed({
		status: row.status ?? "draft",
		completedAt: row.completedAt,
		notarizedFileObjectId: row.notarizedFileObjectId,
		signingProvider: row.signingProvider,
		sealedAt: row.sealedAt,
	})
}

/**
 * True when the review queue still has documents that are not sealed.
 * Used so finishing document 1 does not end the shared IEN appointment before
 * document 2+ can send sign links.
 */
export async function hasUnfinishedIenReviewQueueDocuments(
	appointmentId: string
): Promise<boolean> {
	const rows = await listReviewQueueQuicksignProjectsForAppointment(appointmentId)
	if (rows.length <= 1) return false
	return rows.some(row => !isReviewQueueFileSealed(row))
}

/** Re-open a prematurely ended IEN QuickSign appointment so remaining docs can finalize. */
export async function reopenEndedIenQuicksignAppointmentForRemainingDocs(
	appointmentId: string
): Promise<boolean> {
	const unfinished = await hasUnfinishedIenReviewQueueDocuments(appointmentId)
	if (!unfinished) return false

	const now = new Date()
	const updated = await db
		.update(appointments)
		.set({
			status: "in_session",
			canStart: true,
			canRejoin: true,
			updatedAt: now,
		})
		.where(
			and(
				eq(appointments.id, appointmentId),
				eq(appointments.status, "ended"),
				eq(appointments.kind, "quicksign"),
				eq(appointments.sessionMode, "in_person")
			)
		)
		.returning({ id: appointments.id })

	return updated.length > 0
}
