import { and, eq, inArray, isNotNull, ne, notInArray } from "drizzle-orm"

import { appointmentDocuments, documentReviewRequests, registryActs } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { selectRegistryActRowForMeetingDocument } from "@/modules/v1/registry/select-registry-act-for-meeting-document"
import { CTC_OPEN_STAGES } from "@/modules/v1/signed/lib/ctc-request"

/**
 * RON-201: until the originating ENP certifies and releases a Certified True Copy, its principal
 * must not download the copy or the notarized record it was made from. The gate is on the
 * server (403), not only a hidden button. The ENP (and the ENP's secretary) are never gated.
 */
export const CTC_DOWNLOAD_LOCKED_MESSAGE =
	"This document is available once your notary certifies and releases your Certified True Copy."

const CLOSED_REVIEW_STATUSES = ["cancelled", "declined", "rejected"] as const

/** Pure rule for the stored CTC source copy (the review's only document). */
export function ctcSourceCopyLockedFor(
	row: { clientUserId: string; enpUserId: string | null; ctcStage: string | null },
	viewerUserId: string
): boolean {
	if (!row.ctcStage) return false
	if (row.clientUserId !== viewerUserId) return false
	if (row.enpUserId !== null && row.enpUserId === viewerUserId) return false
	return row.ctcStage !== "certified_released"
}

/**
 * True when `fileId` is the stored source copy of a CTC whose principal is the viewer and the
 * copy has not been certified and released yet.
 */
export async function isCtcSourceCopyLockedForViewer(
	fileId: string,
	viewerUserId: string
): Promise<boolean> {
	const rows = await db
		.select({
			clientUserId: documentReviewRequests.clientUserId,
			enpUserId: documentReviewRequests.enpUserId,
			ctcStage: documentReviewRequests.ctcStage,
		})
		.from(documentReviewRequests)
		.where(
			and(
				eq(documentReviewRequests.ctcSourceFileObjectId, fileId),
				eq(documentReviewRequests.clientUserId, viewerUserId)
			)
		)
	return rows.some(row => ctcSourceCopyLockedFor(row, viewerUserId))
}

/** Registry act ids the viewer has an open (not yet released) CTC request for. */
async function openCtcRegistryActIdsForPrincipal(viewerUserId: string): Promise<string[]> {
	const rows = await db
		.select({ actId: documentReviewRequests.ctcRegistryActId })
		.from(documentReviewRequests)
		.where(
			and(
				eq(documentReviewRequests.clientUserId, viewerUserId),
				isNotNull(documentReviewRequests.ctcRegistryActId),
				inArray(documentReviewRequests.ctcStage, [...CTC_OPEN_STAGES]),
				notInArray(documentReviewRequests.status, [...CLOSED_REVIEW_STATUSES]),
				// The originating ENP is never gated on their own record.
				ne(documentReviewRequests.enpUserId, viewerUserId)
			)
		)
	return [...new Set(rows.map(row => row.actId).filter((id): id is string => Boolean(id)))]
}

/**
 * True when the viewer is the principal of an open CTC request on the notarized record behind
 * `{appointmentId, documentFileId}` (the meeting document key the Notarized page uses).
 */
export async function isNotarizedRecordLockedByOpenCtc(input: {
	viewerUserId: string | null | undefined
	appointmentId: string | null | undefined
	documentFileId: string | null | undefined
}): Promise<boolean> {
	const { viewerUserId, appointmentId, documentFileId } = input
	if (!viewerUserId || !appointmentId || !documentFileId) return false
	const openActIds = await openCtcRegistryActIdsForPrincipal(viewerUserId)
	if (openActIds.length === 0) return false

	const [actRows, docs] = await Promise.all([
		db.select().from(registryActs).where(eq(registryActs.appointmentId, appointmentId)),
		db
			.select({
				fileObjectId: appointmentDocuments.fileObjectId,
				edstEntryNumber: appointmentDocuments.edstEntryNumber,
			})
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, appointmentId)),
	])
	if (!actRows.some(act => openActIds.includes(act.id))) return false
	const targetDoc = docs.find(doc => doc.fileObjectId === documentFileId)
	const act = selectRegistryActRowForMeetingDocument(actRows, documentFileId, {
		edstEntryNumber: targetDoc?.edstEntryNumber,
		liveFileObjectIds: docs.map(doc => doc.fileObjectId),
	})
	return Boolean(act && openActIds.includes(act.id))
}

/**
 * True when `appointmentId` is the quote appointment of a CTC whose principal is the viewer and
 * the copy is not released yet, so no certify output leaks through the meeting routes early.
 */
export async function isCtcAppointmentLockedForViewer(
	appointmentId: string | null | undefined,
	viewerUserId: string | null | undefined
): Promise<boolean> {
	if (!appointmentId || !viewerUserId) return false
	const rows = await db
		.select({
			clientUserId: documentReviewRequests.clientUserId,
			enpUserId: documentReviewRequests.enpUserId,
			ctcStage: documentReviewRequests.ctcStage,
		})
		.from(documentReviewRequests)
		.where(
			and(
				eq(documentReviewRequests.quoteAppointmentId, appointmentId),
				eq(documentReviewRequests.clientUserId, viewerUserId),
				isNotNull(documentReviewRequests.ctcStage)
			)
		)
	return rows.some(row => ctcSourceCopyLockedFor(row, viewerUserId))
}
