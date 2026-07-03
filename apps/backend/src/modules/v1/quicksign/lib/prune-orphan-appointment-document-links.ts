import { and, eq } from "drizzle-orm"

import {
	appointmentDocuments,
	fileObjects,
	meetingSignatureRequests,
	quicksignProjects,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * Remove quote-payment staging PDFs that were never used for signing.
 * IEN QuickSign finalization attaches the `qs_original` file; quote/review flows
 * call this after QuickSign bootstrap so unused staging copies are dropped.
 *
 * Do not call during an active REN meeting session — ENP may upload multiple
 * documents and initiate signing on them one at a time; unsigned uploads are not orphans.
 */
export async function pruneOrphanAppointmentDocumentLinks(
	appointmentId: string,
	options?: { keepFileObjectIds?: string[] }
): Promise<number> {
	const keep = new Set((options?.keepFileObjectIds ?? []).map(id => id.trim()).filter(Boolean))

	const docs = await db
		.select({ fileObjectId: appointmentDocuments.fileObjectId })
		.from(appointmentDocuments)
		.where(eq(appointmentDocuments.appointmentId, appointmentId))

	let removed = 0
	for (const doc of docs) {
		const fileObjectId = doc.fileObjectId?.trim()
		if (!fileObjectId || keep.has(fileObjectId)) continue

		const [file] = await db
			.select({ purpose: fileObjects.purpose })
			.from(fileObjects)
			.where(eq(fileObjects.id, fileObjectId))
			.limit(1)
		if (file?.purpose !== "appointment_attachment") continue

		const [sig] = await db
			.select({ id: meetingSignatureRequests.id })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, fileObjectId)
				)
			)
			.limit(1)
		if (sig) continue

		const [qs] = await db
			.select({ id: quicksignProjects.id })
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.appointmentId, appointmentId),
					eq(quicksignProjects.documentFileObjectId, fileObjectId)
				)
			)
			.limit(1)
		if (qs) continue

		await db
			.delete(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, fileObjectId)
				)
			)
		removed += 1
	}

	return removed
}
