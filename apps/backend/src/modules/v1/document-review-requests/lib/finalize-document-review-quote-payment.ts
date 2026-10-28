import { and, asc, eq } from "drizzle-orm"

import { CONSULTATION_DEFAULT_DURATION_MINUTES } from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	documentReviewRequestFiles,
	documentReviewRequests,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { computeCanStart } from "@/modules/v1/appointments/lib/compute-can-start"

import { activeReviewFileSql } from "./active-review-file"
import { resolveQuoteAppointmentPlaceholderSlot } from "./quote-proposed-slots"
import {
	resolveReviewSessionSignerSlots,
	rolesFromSessionSignerSlots,
} from "./session-signer-slots"

export type DocumentReviewQuoteFinalizeEmitter = (
	clientUserId: string,
	enpUserId: string | null,
	payload: { reviewRequestId: string; status: "approved"; appointmentId?: string }
) => void

export type DocumentReviewQuoteFinalizeHooks = {
	/**
	 * Optional QuickSign bootstrap after the meeting is ready.
	 * Callers that can reach DocumentReviewRequestsService should wire this.
	 */
	bootstrapQuicksignMeetings?: (args: {
		reviewId: string
		parentAppointmentId: string
	}) => Promise<void>
}

/**
 * REN and hybrid: after staging quote appointment confirms, mark the review approved.
 * Signers with different schedules share this one meeting and document; each signer
 * may only join during their own slot window.
 */
export async function tryFinalizeDocumentReviewAfterQuotePayment(
	appointmentId: string,
	emitUpdated: DocumentReviewQuoteFinalizeEmitter,
	hooks?: DocumentReviewQuoteFinalizeHooks
): Promise<boolean> {
	const [review] = await db
		.select()
		.from(documentReviewRequests)
		.where(
			and(
				eq(documentReviewRequests.quoteAppointmentId, appointmentId),
				eq(documentReviewRequests.status, "quote_sent")
			)
		)
		.limit(1)
	if (!review) return false

	const [apt] = await db
		.select({
			status: appointments.status,
			scheduledAt: appointments.scheduledAt,
			durationMinutes: appointments.durationMinutes,
		})
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	if (!apt || apt.status !== "confirmed") return false
	if (review.sessionMode !== "remote" && review.sessionMode !== "hybrid") return false

	const now = new Date()
	const scheduledAt = resolveQuoteAppointmentPlaceholderSlot(review)
	const durationMinutes =
		review.quoteDurationMinutes ??
		apt.durationMinutes ??
		((review.appointmentPurpose ?? "notarization") === "consultation"
			? CONSULTATION_DEFAULT_DURATION_MINUTES
			: 60)
	const slots = resolveReviewSessionSignerSlots({
		sessionSignerSlots: review.sessionSignerSlots,
		sessionSignerRoles: review.sessionSignerRoles,
		fallbackScheduledAt: scheduledAt.toISOString(),
	})

	const canStart = computeCanStart({
		status: "confirmed",
		scheduledAt,
		durationMinutes,
		now,
		leadMinutes: env.APPOINTMENT_SESSION_LEAD_MINUTES,
	})

	await db
		.update(appointments)
		.set({
			scheduledAt,
			canStart,
			sessionSignerSlots: slots,
			sessionSignerRoles: slots.map(slot => slot.role),
			expectedSessionSignerCount: slots.length,
			updatedAt: now,
		})
		.where(eq(appointments.id, appointmentId))

	const isHybrid = review.sessionMode === "hybrid"
	if (isHybrid) {
		// Participants may have changed after the shell copied its documents; re-seat them.
		await reseatQuoteShellDocuments(review.id, appointmentId, scheduledAt.toISOString())
	}

	await db
		.update(documentReviewRequests)
		.set({
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: appointmentId,
			quoteScheduledAt: scheduledAt,
			respondedAt: now,
			// Paid: the hybrid signing setup can no longer be edited.
			...(isHybrid ? { hybridSetupLockedAt: now } : {}),
			updatedAt: now,
		})
		.where(eq(documentReviewRequests.id, review.id))

	if (hooks?.bootstrapQuicksignMeetings) {
		await hooks.bootstrapQuicksignMeetings({
			reviewId: review.id,
			parentAppointmentId: appointmentId,
		})
	}

	emitUpdated(review.clientUserId, review.enpUserId, {
		reviewRequestId: review.id,
		status: "approved",
		appointmentId,
	})
	return true
}

/**
 * Rewrite each shell document's signer seats from its review file. Pairs by position, the
 * same way the QuickSign bootstrap pairs review files with shell documents; skips when the
 * two lists differ in length, since there is then no safe pairing.
 */
async function reseatQuoteShellDocuments(
	reviewId: string,
	appointmentId: string,
	fallbackScheduledAt: string
): Promise<void> {
	const files = await db
		.select({
			sessionSignerSlots: documentReviewRequestFiles.sessionSignerSlots,
			sessionSignerRoles: documentReviewRequestFiles.sessionSignerRoles,
			expectedSessionSignerCount: documentReviewRequestFiles.expectedSessionSignerCount,
		})
		.from(documentReviewRequestFiles)
		.where(and(eq(documentReviewRequestFiles.reviewRequestId, reviewId), activeReviewFileSql()))
		.orderBy(asc(documentReviewRequestFiles.sortOrder), asc(documentReviewRequestFiles.createdAt))
	const docs = await db
		.select({ fileObjectId: appointmentDocuments.fileObjectId })
		.from(appointmentDocuments)
		.where(eq(appointmentDocuments.appointmentId, appointmentId))
		.orderBy(asc(appointmentDocuments.createdAt))
	if (files.length === 0 || files.length !== docs.length) return

	for (const [index, file] of files.entries()) {
		const slots = resolveReviewSessionSignerSlots({
			sessionSignerSlots: file.sessionSignerSlots,
			sessionSignerRoles: file.sessionSignerRoles,
			fallbackScheduledAt,
		})
		await db
			.update(appointmentDocuments)
			.set({
				sessionSignerSlots: slots,
				sessionSignerRoles: rolesFromSessionSignerSlots(slots),
				expectedSessionSignerCount: slots.length,
			})
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, docs[index]!.fileObjectId)
				)
			)
	}
}
