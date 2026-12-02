import { ORPCError } from "@orpc/server"
import { and, eq, isNull, ne, notInArray, or, sql } from "drizzle-orm"

import {
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	signingDocumentFields,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	lockProjectsAfterCeremony,
	runSigningTransaction,
} from "../../qsign-signing/qsign-signing.lock"

/** Resolve an unsigned slot through the account owning its current email, never through a client supplied user id. */
export async function relinkMeetingSignerEmail(
	appointmentId: string,
	documentId?: string,
	correction?: { oldEmail: string; newEmail: string }
) {
	const projects = await db
		.select({ id: quicksignProjects.id, documentId: quicksignProjects.documentFileObjectId })
		.from(quicksignProjects)
		.where(
			and(
				eq(quicksignProjects.appointmentId, appointmentId),
				notInArray(quicksignProjects.status, ["cancelled", "completed"]),
				...(documentId ? [eq(quicksignProjects.documentFileObjectId, documentId)] : []),
				eq(quicksignProjects.signingProvider, "qsign")
			)
		)
	const first = projects.find(project => project.documentId)
	if (!first?.documentId) return
	const scope = { kind: "meeting" as const, appointmentId, documentFileObjectId: first.documentId }
	await runSigningTransaction(scope, undefined, async tx => {
		await lockProjectsAfterCeremony(
			tx,
			scope,
			projects.map(project => project.id)
		)
		for (const project of projects) {
			if (!project.documentId) continue
			const slots = await tx
				.select()
				.from(quicksignSigners)
				.where(
					and(
						eq(quicksignSigners.projectId, project.id),
						...(correction
							? [
									sql`lower(${quicksignSigners.email}) = ${correction.oldEmail.trim().toLowerCase()}`,
								]
							: [])
					)
				)
			for (const slot of slots) {
				if (slot.role === "notary") continue
				if (!correction && slot.userId) continue
				const email = (correction?.newEmail ?? slot.email).trim().toLowerCase()
				const [account] = await tx
					.select({ id: users.id })
					.from(users)
					.where(and(sql`lower(${users.email}) = ${email}`, isNull(users.deletedAt)))
					.limit(1)
				const nextUserId = account?.id ?? null
				if (!correction && slot.userId === nextUserId) continue
				const [collision] = await tx
					.select({ id: quicksignSigners.id })
					.from(quicksignSigners)
					.where(
						and(
							eq(quicksignSigners.projectId, project.id),
							ne(quicksignSigners.id, slot.id),
							or(
								sql`lower(${quicksignSigners.email}) = ${email}`,
								...(nextUserId ? [eq(quicksignSigners.userId, nextUserId)] : [])
							)
						)
					)
					.limit(1)
				if (collision)
					throw new ORPCError("CONFLICT", {
						message: "That account is already assigned to another signer on this document.",
					})
				const ownedFields = and(
					eq(signingDocumentFields.appointmentId, appointmentId),
					eq(signingDocumentFields.documentFileObjectId, project.documentId!),
					eq(signingDocumentFields.role, slot.role),
					or(
						eq(signingDocumentFields.quicksignSignerId, slot.id),
						...(slot.userId ? [eq(signingDocumentFields.signerUserId, slot.userId)] : [])
					)
				)
				const fields = await tx
					.select({ signedAt: signingDocumentFields.signedAt })
					.from(signingDocumentFields)
					.where(ownedFields)
				const requests = slot.userId
					? await tx
							.select()
							.from(meetingSignatureRequests)
							.where(
								and(
									eq(meetingSignatureRequests.appointmentId, appointmentId),
									eq(meetingSignatureRequests.documentFileObjectId, project.documentId!),
									eq(meetingSignatureRequests.signerUserId, slot.userId)
								)
							)
					: []
				if (
					slot.signedAt ||
					fields.some(field => field.signedAt) ||
					requests.some(request => request.status === "signed")
				) {
					if (correction)
						throw new ORPCError("CONFLICT", {
							message: "A signer who has already signed cannot be reassigned.",
						})
					continue
				}
				const now = new Date()
				await tx
					.update(quicksignSigners)
					.set({
						email,
						userId: nextUserId,
						...(correction
							? {
									accessGeneration: slot.accessGeneration + 1,
									inviteTokenHash: null,
									inviteTokenIssuedAt: null,
								}
							: {}),
						updatedAt: now,
					})
					.where(eq(quicksignSigners.id, slot.id))
				await tx
					.update(signingDocumentFields)
					.set({
						signerUserId: nextUserId,
						quicksignSignerId: nextUserId ? null : slot.id,
						updatedAt: now,
					})
					.where(ownedFields)
				if (nextUserId) {
					if (requests.length)
						await tx
							.update(meetingSignatureRequests)
							.set({ signerUserId: nextUserId, updatedAt: now })
							.where(eq(meetingSignatureRequests.id, requests[0]!.id))
					else
						await tx
							.insert(meetingSignatureRequests)
							.values({
								appointmentId,
								documentFileObjectId: project.documentId!,
								signerUserId: nextUserId,
								signerRole: slot.role === "witness" ? "witness" : "principal",
								signingOrder: slot.sequenceOrder,
								status: "pending",
								signingProvider: "qsign",
								createdAt: now,
								updatedAt: now,
							})
							.onConflictDoNothing()
				} else if (requests.length)
					await tx
						.delete(meetingSignatureRequests)
						.where(eq(meetingSignatureRequests.id, requests[0]!.id))
			}
		}
	})
}
