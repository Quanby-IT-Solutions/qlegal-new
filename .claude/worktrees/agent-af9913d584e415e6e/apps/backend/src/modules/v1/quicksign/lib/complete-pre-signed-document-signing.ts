import { and, eq, isNull, ne } from "drizzle-orm"

import { meetingSignatureRequests, quicksignProjects, quicksignSigners } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/** Mark all meeting signers and the QuickSign project complete for pre-signed documents. */
export async function completePreSignedDocumentSigning(args: {
	projectId: string
	appointmentId: string
	documentFileId: string
}): Promise<void> {
	const now = new Date()
	await db
		.update(meetingSignatureRequests)
		.set({ status: "signed", signedAt: now, updatedAt: now })
		.where(
			and(
				eq(meetingSignatureRequests.appointmentId, args.appointmentId),
				eq(meetingSignatureRequests.documentFileObjectId, args.documentFileId),
				ne(meetingSignatureRequests.status, "signed")
			)
		)

	await db
		.update(quicksignSigners)
		.set({ signedAt: now, updatedAt: now })
		.where(and(eq(quicksignSigners.projectId, args.projectId), isNull(quicksignSigners.signedAt)))

	await db
		.update(quicksignProjects)
		.set({ status: "completed", completedAt: now, updatedAt: now })
		.where(and(eq(quicksignProjects.id, args.projectId), ne(quicksignProjects.status, "completed")))
}
