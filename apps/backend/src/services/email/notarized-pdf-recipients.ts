import { and, eq, inArray, sql } from "drizzle-orm"

import {
	appointmentDocuments,
	appointments,
	meetingSignatureRequests,
	quicksignSigners,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * Who gets a notarized PDF: shared by the first delivery (`NotarizedPdfDeliveryService`) and
 * T-015 corrected-copy notices (`RevisionDeliveryService`), so both resolve the same people.
 */

/**
 * Meeting instruments intentionally leave quicksign_projects.appointment_id null
 * (multiple docs per appointment). Resolve via appointment_documents / meeting signatures.
 */
export async function resolveLinkedAppointmentId(row: {
	appointmentId: string | null
	documentFileObjectId: string
}): Promise<string | null> {
	const linked = row.appointmentId?.trim()
	if (linked) return linked

	const fileId = row.documentFileObjectId?.trim()
	if (!fileId) return null

	const [docLink] = await db
		.select({ appointmentId: appointmentDocuments.appointmentId })
		.from(appointmentDocuments)
		.where(eq(appointmentDocuments.fileObjectId, fileId))
		.limit(1)
	if (docLink?.appointmentId?.trim()) return docLink.appointmentId

	const [sigLink] = await db
		.select({ appointmentId: meetingSignatureRequests.appointmentId })
		.from(meetingSignatureRequests)
		.where(eq(meetingSignatureRequests.documentFileObjectId, fileId))
		.limit(1)
	return sigLink?.appointmentId?.trim() || null
}

export async function resolveDeliveryRecipients(
	row: {
		id: string
		enpUserId: string
		appointmentId: string | null
		documentFileObjectId: string
	},
	enpEmail: string
): Promise<{ principals: string[]; witnesses: string[] }> {
	const enpNorm = enpEmail.trim().toLowerCase()
	const principals = new Map<string, string>()
	const witnesses = new Map<string, string>()

	const qsSigners = await db
		.select({ email: quicksignSigners.email, role: quicksignSigners.role })
		.from(quicksignSigners)
		.where(eq(quicksignSigners.projectId, row.id))

	for (const s of qsSigners) {
		const email = s.email.trim()
		if (!email || email.toLowerCase() === enpNorm) continue
		if (s.role === "principal") principals.set(email.toLowerCase(), email)
		else if (s.role === "witness") witnesses.set(email.toLowerCase(), email)
	}

	const appointmentId = await resolveLinkedAppointmentId(row)
	if (appointmentId) {
		const meetingSigners = await db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, row.documentFileObjectId)
				)
			)

		const principalWitness = meetingSigners.filter(
			s => s.signerRole === "principal" || s.signerRole === "witness"
		)
		const userIds = principalWitness.map(s => s.signerUserId)
		if (userIds.length > 0) {
			const userRows = await db
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(inArray(users.id, userIds))
			const roleByUserId = new Map(principalWitness.map(s => [s.signerUserId, s.signerRole]))
			for (const u of userRows) {
				const email = u.email?.trim()
				if (!email || email.toLowerCase() === enpNorm) continue
				const role = roleByUserId.get(u.id)
				if (role === "principal") principals.set(email.toLowerCase(), email)
				else if (role === "witness") witnesses.set(email.toLowerCase(), email)
			}
		}

		if (principals.size === 0) {
			const [clientRow] = await db
				.select({ email: users.email })
				.from(appointments)
				.innerJoin(users, eq(users.id, appointments.clientUserId))
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			const clientEmail = clientRow?.email?.trim()
			if (clientEmail && clientEmail.toLowerCase() !== enpNorm) {
				principals.set(clientEmail.toLowerCase(), clientEmail)
			}
		}
	}

	return { principals: [...principals.values()], witnesses: [...witnesses.values()] }
}

export async function resolvePrincipalUserId(row: {
	id: string
	appointmentId: string | null
	documentFileObjectId: string
}): Promise<string | null> {
	const appointmentId = await resolveLinkedAppointmentId(row)
	if (appointmentId) {
		// Prefer the document principal signer (covers proxy / multi-party meetings).
		const [principalSigner] = await db
			.select({ signerUserId: meetingSignatureRequests.signerUserId })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, row.documentFileObjectId),
					eq(meetingSignatureRequests.signerRole, "principal")
				)
			)
			.limit(1)
		if (principalSigner?.signerUserId?.trim()) return principalSigner.signerUserId

		const [appt] = await db
			.select({ clientUserId: appointments.clientUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (appt?.clientUserId?.trim()) return appt.clientUserId
	} else {
		// Signature rows without a file→appointment document link (rare race).
		const [principalByFile] = await db
			.select({ signerUserId: meetingSignatureRequests.signerUserId })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.documentFileObjectId, row.documentFileObjectId),
					eq(meetingSignatureRequests.signerRole, "principal")
				)
			)
			.limit(1)
		if (principalByFile?.signerUserId?.trim()) return principalByFile.signerUserId
	}

	const principalSigners = await db
		.select({ email: quicksignSigners.email })
		.from(quicksignSigners)
		.where(and(eq(quicksignSigners.projectId, row.id), eq(quicksignSigners.role, "principal")))

	for (const signer of principalSigners) {
		const email = signer.email.trim().toLowerCase()
		if (!email) continue
		const [user] = await db
			.select({ id: users.id })
			.from(users)
			.where(sql`lower(${users.email}) = ${email}`)
			.limit(1)
		if (user?.id) return user.id
	}

	return null
}
