import { ORPCError } from "@orpc/server"
import { and, eq, inArray, isNull } from "drizzle-orm"

import {
	appointments,
	clientProfiles,
	documentReviewRequests,
	enbAccessRequests,
	enpProfiles,
	ienNotarialAttestations,
	quicksignProjects,
	secretarySubOrgMemberships,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { enpInSecretaryOrg } from "@/modules/v1/secretary/lib/enp-in-secretary-org"

import {
	CLIENT_ENA_DM_FORBIDDEN_MESSAGE,
	isClientEnaDmPair,
	type DmParticipantKind,
} from "./client-ena-dm"

export type { DmParticipantKind }
export { CLIENT_ENA_DM_FORBIDDEN_MESSAGE, isClientEnaDmPair }

const UNRESTRICTED_DM_KINDS: ReadonlySet<DmParticipantKind> = new Set([
	"sales",
	"accounting",
	"warehouse",
])

const SECRETARY_DM_FORBIDDEN_MESSAGE =
	"Secretary direct messaging is limited to clients connected to an ENP in the secretary's sub-organization."

function isEnaPlatformRole(
	platformRole: (typeof users.$inferSelect)["platformRole"] | null | undefined
): boolean {
	// ENA / notarial admin only — not Quanby tech (super_admin).
	return platformRole === "admin" || platformRole === "sub_org_admin"
}

export function classifyDmParticipant(user: {
	platformRole: (typeof users.$inferSelect)["platformRole"] | null
	hasClientProfile: string | null
	hasEnpProfile: string | null
	courseCompletedAt: Date | null
	commissionCertificateStatus: string | null
}): DmParticipantKind {
	if (user.platformRole === "super_admin") return "tech"
	if (user.platformRole === "sales") return "sales"
	if (user.platformRole === "accounting") return "accounting"
	if (user.platformRole === "warehouse") return "warehouse"
	if (user.platformRole === "secretary") return "secretary"
	if (isEnaPlatformRole(user.platformRole)) return "ena"
	// Only effective ENP users are labeled ENP. An incomplete ENP application may still have
	// an enp_profiles row, but the account remains a client until coursework or commission
	// approval qualifies it for the ENP portal.
	if (
		user.hasEnpProfile &&
		((user.courseCompletedAt !== null && user.courseCompletedAt !== undefined) ||
			user.commissionCertificateStatus === "approved")
	)
		return "enp"
	if (user.hasClientProfile) return "client"
	return "other"
}

/** Batched variant of resolveDmParticipantKind — one query for the whole id set. */
export async function resolveDmParticipantKinds(
	userIds: readonly string[]
): Promise<Map<string, DmParticipantKind>> {
	const kinds = new Map<string, DmParticipantKind>()
	const uniqueIds = [...new Set(userIds)]
	if (uniqueIds.length === 0) return kinds

	const rows = await db
		.select({
			id: users.id,
			platformRole: users.platformRole,
			hasClientProfile: clientProfiles.userId,
			hasEnpProfile: enpProfiles.userId,
			courseCompletedAt: enpProfiles.courseCompletedAt,
			commissionCertificateStatus: enpProfiles.commissionCertificateStatus,
		})
		.from(users)
		.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
		.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
		.where(and(inArray(users.id, uniqueIds), isNull(users.deletedAt)))

	for (const row of rows) {
		if (!kinds.has(row.id)) kinds.set(row.id, classifyDmParticipant(row))
	}
	for (const id of uniqueIds) {
		if (!kinds.has(id)) kinds.set(id, "other")
	}
	return kinds
}

export async function resolveDmParticipantKind(userId: string): Promise<DmParticipantKind> {
	const kinds = await resolveDmParticipantKinds([userId])
	return kinds.get(userId) ?? "other"
}

async function hasAssignedAppointmentClient(
	secretaryUserId: string,
	clientUserId: string
): Promise<boolean> {
	const [row] = await db
		.select({ id: appointments.id })
		.from(secretarySubOrgMemberships)
		.innerJoin(enpProfiles, enpInSecretaryOrg())
		.innerJoin(appointments, eq(appointments.enpUserId, enpProfiles.userId))
		.where(
			and(
				eq(secretarySubOrgMemberships.secretaryUserId, secretaryUserId),
				eq(secretarySubOrgMemberships.kind, "enp"),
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
		.from(secretarySubOrgMemberships)
		.innerJoin(enpProfiles, enpInSecretaryOrg())
		.innerJoin(documentReviewRequests, eq(documentReviewRequests.enpUserId, enpProfiles.userId))
		.where(
			and(
				eq(secretarySubOrgMemberships.secretaryUserId, secretaryUserId),
				eq(secretarySubOrgMemberships.kind, "enp"),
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
		.from(secretarySubOrgMemberships)
		.innerJoin(enpProfiles, enpInSecretaryOrg())
		.innerJoin(enbAccessRequests, eq(enbAccessRequests.enpUserId, enpProfiles.userId))
		.where(
			and(
				eq(secretarySubOrgMemberships.secretaryUserId, secretaryUserId),
				eq(secretarySubOrgMemberships.kind, "enp"),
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
		.from(secretarySubOrgMemberships)
		.innerJoin(enpProfiles, enpInSecretaryOrg())
		.innerJoin(quicksignProjects, eq(quicksignProjects.enpUserId, enpProfiles.userId))
		.innerJoin(
			ienNotarialAttestations,
			eq(ienNotarialAttestations.quicksignProjectId, quicksignProjects.id)
		)
		.where(
			and(
				eq(secretarySubOrgMemberships.secretaryUserId, secretaryUserId),
				eq(secretarySubOrgMemberships.kind, "enp"),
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
		hasAssignedQuicksignPrincipalClient(secretaryUserId, clientUserId)
	)
}

/** Throws when a client and ENA would message each other. */
export async function assertClientEnaDmAllowed(userIdA: string, userIdB: string): Promise<void> {
	const kinds = await resolveDmParticipantKinds([userIdA, userIdB])
	return assertClientEnaDmAllowedForKinds(
		kinds.get(userIdA) ?? "other",
		kinds.get(userIdB) ?? "other",
		userIdA,
		userIdB
	)
}

/** Same check with participant kinds already resolved (lets list endpoints batch the lookups). */
export async function assertClientEnaDmAllowedForKinds(
	kindA: DmParticipantKind,
	kindB: DmParticipantKind,
	userIdA: string,
	userIdB: string
): Promise<void> {
	// Sales, accounting and warehouse may message clients, ENPs, and operators without the secretary/ENA restrictions.
	if (UNRESTRICTED_DM_KINDS.has(kindA) || UNRESTRICTED_DM_KINDS.has(kindB)) {
		return
	}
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
