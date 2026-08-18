import { ORPCError } from "@orpc/server"
import { and, eq, isNull } from "drizzle-orm"

import {
	appointments,
	clientProfiles,
	documentReviewRequests,
	enbAccessRequests,
	enpProfiles,
	ienNotarialAttestations,
	quicksignProjects,
	secretaryEnpAssignments,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	CLIENT_ENA_DM_FORBIDDEN_MESSAGE,
	isClientEnaDmPair,
	type DmParticipantKind,
} from "./client-ena-dm"

export type { DmParticipantKind }
export { CLIENT_ENA_DM_FORBIDDEN_MESSAGE, isClientEnaDmPair }

const SECRETARY_DM_FORBIDDEN_MESSAGE =
	"Secretary direct messaging is limited to clients connected to an active assigned ENP."

function isEnaPlatformRole(
	platformRole: (typeof users.$inferSelect)["platformRole"] | null | undefined
): boolean {
	// ENA / notarial admin only — not Quanby tech (super_admin).
	return platformRole === "admin" || platformRole === "sub_org_admin"
}

export async function resolveDmParticipantKind(userId: string): Promise<DmParticipantKind> {
	const [user] = await db
		.select({
			platformRole: users.platformRole,
			hasClientProfile: clientProfiles.userId,
			hasEnpProfile: enpProfiles.userId,
		})
		.from(users)
		.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
		.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
		.where(and(eq(users.id, userId), isNull(users.deletedAt)))
		.limit(1)

	if (!user) return "other"
	if (user.platformRole === "super_admin") return "tech"
	if (user.platformRole === "secretary") return "secretary"
	if (isEnaPlatformRole(user.platformRole)) return "ena"
	// Any ENP profile (including mid-certification) may message ENA; pure clients may not.
	if (user.hasEnpProfile) return "enp"
	if (user.hasClientProfile) return "client"
	return "other"
}

async function hasAssignedAppointmentClient(
	secretaryUserId: string,
	clientUserId: string
): Promise<boolean> {
	const [row] = await db
		.select({ id: appointments.id })
		.from(secretaryEnpAssignments)
		.innerJoin(appointments, eq(appointments.enpUserId, secretaryEnpAssignments.enpUserId))
		.where(
			and(
				eq(secretaryEnpAssignments.secretaryUserId, secretaryUserId),
				isNull(secretaryEnpAssignments.deactivatedAt),
				eq(appointments.clientUserId, clientUserId)
			)
		)
		.limit(1)
	return Boolean(row)
}

async function hasAssignedDocumentReviewClient(
	secretaryUserId: string,
	clientUserId: string
): Promise<boolean> {
	const [row] = await db
		.select({ id: documentReviewRequests.id })
		.from(secretaryEnpAssignments)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.enpUserId, secretaryEnpAssignments.enpUserId)
		)
		.where(
			and(
				eq(secretaryEnpAssignments.secretaryUserId, secretaryUserId),
				isNull(secretaryEnpAssignments.deactivatedAt),
				eq(documentReviewRequests.clientUserId, clientUserId)
			)
		)
		.limit(1)
	return Boolean(row)
}

async function hasAssignedEnbAccessClient(
	secretaryUserId: string,
	clientUserId: string
): Promise<boolean> {
	const [row] = await db
		.select({ id: enbAccessRequests.id })
		.from(secretaryEnpAssignments)
		.innerJoin(
			enbAccessRequests,
			eq(enbAccessRequests.enpUserId, secretaryEnpAssignments.enpUserId)
		)
		.where(
			and(
				eq(secretaryEnpAssignments.secretaryUserId, secretaryUserId),
				isNull(secretaryEnpAssignments.deactivatedAt),
				eq(enbAccessRequests.requesterUserId, clientUserId)
			)
		)
		.limit(1)
	return Boolean(row)
}

async function hasAssignedQuicksignPrincipalClient(
	secretaryUserId: string,
	clientUserId: string
): Promise<boolean> {
	const [row] = await db
		.select({ id: quicksignProjects.id })
		.from(secretaryEnpAssignments)
		.innerJoin(
			quicksignProjects,
			eq(quicksignProjects.enpUserId, secretaryEnpAssignments.enpUserId)
		)
		.innerJoin(
			ienNotarialAttestations,
			eq(ienNotarialAttestations.quicksignProjectId, quicksignProjects.id)
		)
		.where(
			and(
				eq(secretaryEnpAssignments.secretaryUserId, secretaryUserId),
				isNull(secretaryEnpAssignments.deactivatedAt),
				eq(ienNotarialAttestations.role, "principal"),
				eq(ienNotarialAttestations.userId, clientUserId)
			)
		)
		.limit(1)
	return Boolean(row)
}

async function hasActiveSecretaryClientConnection(
	secretaryUserId: string,
	clientUserId: string
): Promise<boolean> {
	return (
		(await hasAssignedAppointmentClient(secretaryUserId, clientUserId)) ||
		(await hasAssignedDocumentReviewClient(secretaryUserId, clientUserId)) ||
		(await hasAssignedEnbAccessClient(secretaryUserId, clientUserId)) ||
		(await hasAssignedQuicksignPrincipalClient(secretaryUserId, clientUserId))
	)
}

/** Throws when a client and ENA would message each other. */
export async function assertClientEnaDmAllowed(userIdA: string, userIdB: string): Promise<void> {
	const [kindA, kindB] = await Promise.all([
		resolveDmParticipantKind(userIdA),
		resolveDmParticipantKind(userIdB),
	])
	if (kindA === "secretary" || kindB === "secretary") {
		const secretaryUserId = kindA === "secretary" ? userIdA : userIdB
		const clientUserId = kindA === "client" ? userIdA : kindB === "client" ? userIdB : null
		if (!clientUserId) {
			throw new ORPCError("FORBIDDEN", { message: SECRETARY_DM_FORBIDDEN_MESSAGE })
		}
		if (!(await hasActiveSecretaryClientConnection(secretaryUserId, clientUserId))) {
			throw new ORPCError("FORBIDDEN", { message: SECRETARY_DM_FORBIDDEN_MESSAGE })
		}
		return
	}
	if (isClientEnaDmPair(kindA, kindB)) {
		throw new ORPCError("FORBIDDEN", { message: CLIENT_ENA_DM_FORBIDDEN_MESSAGE })
	}
}
