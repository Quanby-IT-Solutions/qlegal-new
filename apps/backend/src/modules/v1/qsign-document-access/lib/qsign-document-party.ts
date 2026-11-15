import { and, eq, inArray, sql } from "drizzle-orm"

import { appointments, quicksignProjects, quicksignSigners, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	projectIdsForQsignDocumentAccess,
	type QsignDocumentAccessRow,
} from "./qsign-document-access.lookup"

export type QsignDocumentRole = "enp" | "principal" | "witness"

/**
 * The signed-in user's role on a sealed qsign document, or null when they have none:
 * the document's ENP; a principal (a principal signer matched by email, or the client who
 * booked the notarization appointment); or a witness signer.
 */
export async function qsignDocumentRoleOf(
	access: QsignDocumentAccessRow,
	userId: string | null | undefined
): Promise<QsignDocumentRole | null> {
	if (!userId) return null
	if (userId === access.enpUserId) return "enp"

	let appointmentId = access.appointmentId
	if (!appointmentId) {
		const [project] = await db
			.select({ appointmentId: quicksignProjects.appointmentId })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, access.primaryQuicksignProjectId))
			.limit(1)
		appointmentId = project?.appointmentId ?? null
	}
	if (appointmentId) {
		const [appointment] = await db
			.select({ clientUserId: appointments.clientUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (appointment?.clientUserId === userId) return "principal"
	}

	const [user] = await db
		.select({ email: users.email })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	const email = user?.email?.trim().toLowerCase()
	if (!email) return null
	const projectIds = await projectIdsForQsignDocumentAccess(access)
	const signers = await db
		.select({ role: quicksignSigners.role })
		.from(quicksignSigners)
		.where(
			and(
				inArray(quicksignSigners.projectId, projectIds),
				sql`lower(${quicksignSigners.email}) = ${email}`
			)
		)
	if (signers.some(signer => signer.role === "principal")) return "principal"
	if (signers.some(signer => signer.role === "notary")) return "enp"
	if (signers.length) return "witness"
	return null
}
