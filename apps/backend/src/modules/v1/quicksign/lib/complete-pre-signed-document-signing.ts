import { and, eq, inArray, isNull, ne, or, sql } from "drizzle-orm"

import {
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { loadQsignPreSignedPartyUserIds } from "./qsign-pre-signed-parties"

/**
 * Mark pre-signed parties as signed for a document signed before the session.
 *
 * Legacy (DocOnChain / no provider): every meeting signer and QuickSign signer is marked
 * signed and the project is completed, because the original PDF is the deliverable.
 *
 * QSign (`signingProvider === "qsign"`): only the parties who already signed the uploaded
 * PDF are marked signed. The ENP and anyone added later (witnesses, extra principals) still
 * sign in QSign, and the project stays open until the QSign seal completes it.
 */
export async function completePreSignedDocumentSigning(args: {
	projectId: string
	appointmentId: string
	documentFileId: string
	signingProvider?: string | null
}): Promise<void> {
	if (args.signingProvider === "qsign") {
		await markQsignPreSignedPartiesSigned(args)
		return
	}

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

/**
 * QSign pre-signed: stamp only the upload's parties; never the notary, never the project.
 * Returns how many rows it stamped (0 when every party was already signed).
 */
export async function markQsignPreSignedPartiesSigned(args: {
	projectId: string
	appointmentId: string
	documentFileId: string
}): Promise<number> {
	const partyUserIds = [
		...(await loadQsignPreSignedPartyUserIds(args.appointmentId, args.documentFileId)),
	]
	if (partyUserIds.length === 0) return 0

	const now = new Date()
	const requests = await db
		.update(meetingSignatureRequests)
		.set({ status: "signed", signedAt: now, updatedAt: now })
		.where(
			and(
				eq(meetingSignatureRequests.appointmentId, args.appointmentId),
				eq(meetingSignatureRequests.documentFileObjectId, args.documentFileId),
				ne(meetingSignatureRequests.signerRole, "notary"),
				ne(meetingSignatureRequests.status, "signed"),
				inArray(meetingSignatureRequests.signerUserId, partyUserIds)
			)
		)
		.returning({ id: meetingSignatureRequests.id })

	const emailRows = await db
		.select({ email: users.email })
		.from(users)
		.where(inArray(users.id, partyUserIds))
	const emails = emailRows.map(row => row.email.trim().toLowerCase()).filter(Boolean)

	const slots = await db
		.update(quicksignSigners)
		.set({ signedAt: now, updatedAt: now })
		.where(
			and(
				eq(quicksignSigners.projectId, args.projectId),
				ne(quicksignSigners.role, "notary"),
				isNull(quicksignSigners.signedAt),
				emails.length > 0
					? or(
							inArray(quicksignSigners.userId, partyUserIds),
							inArray(sql`lower(${quicksignSigners.email})`, emails)
						)
					: inArray(quicksignSigners.userId, partyUserIds)
			)
		)
		.returning({ id: quicksignSigners.id })
	return requests.length + slots.length
}
