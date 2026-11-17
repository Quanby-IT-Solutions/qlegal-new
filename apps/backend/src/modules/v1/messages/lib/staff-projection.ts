import type { users } from "@repo/db/schema"

import { resolveSupportPeerDisplayName } from "./support-peer-display"

type PlatformRole = (typeof users.$inferSelect)["platformRole"]

/**
 * T-009 Fix A: the id a non-staff viewer sees for every super admin ("QLegal Tech Team").
 * Clients never receive a staff member's user id, name or email; `openConversation` and
 * `getPeerProfile` accept this id and resolve it on the server.
 */
export const QLEGAL_TEAM_PEER_ID = "qlegal-tech-team"

export function isQlegalTeamPeerId(id: string | null | undefined): boolean {
	return id === QLEGAL_TEAM_PEER_ID
}

/** Any platform role (operators, desks) is staff; ENPs, lawyers and clients are not. */
export function isStaffPlatformRole(role: PlatformRole | null | undefined): boolean {
	return Boolean(role) && role !== "none"
}

/** Super admins answer as one team toward non-staff viewers. */
export function isTeamPlatformRole(role: PlatformRole | null | undefined): boolean {
	return role === "super_admin"
}

/**
 * What one viewer may see of the users in a conversation. Staff viewers see everything as
 * stored; non-staff viewers get the team id for super admins and no staff email.
 */
export type DmViewerProjection = {
	viewerIsStaff: boolean
	/** Super admin user ids among the users this projection was built for. */
	teamUserIds: ReadonlySet<string>
}

export const STAFF_VIEW: DmViewerProjection = { viewerIsStaff: true, teamUserIds: new Set() }

export function buildDmViewerProjection(
	viewerUserId: string,
	rolesByUserId: ReadonlyMap<string, PlatformRole | null | undefined>
): DmViewerProjection {
	if (isStaffPlatformRole(rolesByUserId.get(viewerUserId))) return STAFF_VIEW
	const teamUserIds = new Set<string>()
	for (const [id, role] of rolesByUserId) {
		if (id !== viewerUserId && isTeamPlatformRole(role)) teamUserIds.add(id)
	}
	return { viewerIsStaff: false, teamUserIds }
}

export function projectDmUserId(id: string, projection: DmViewerProjection): string {
	if (projection.viewerIsStaff) return id
	return projection.teamUserIds.has(id) ? QLEGAL_TEAM_PEER_ID : id
}

/** A staff member's email is never shown to a non-staff viewer. */
export function projectDmPeerEmail(
	email: string,
	peerRole: PlatformRole | null | undefined,
	projection: DmViewerProjection
): string | null {
	if (projection.viewerIsStaff) return email
	return isStaffPlatformRole(peerRole) ? null : email
}

/** The name a non-staff viewer sees for a sender: desks by their desk name, never a person. */
export function projectDmSenderName(
	rawName: string | null | undefined,
	senderRole: PlatformRole | null | undefined,
	fallback = "User"
): string {
	return resolveSupportPeerDisplayName(senderRole, rawName?.trim() || fallback)
}

type MessageLike = { senderId: string; replyTo?: { senderId: string } | null }

/** Re-labels sender ids in a message DTO (and its reply quote) for one viewer. */
export function projectDmMessage<T extends MessageLike>(dto: T, projection: DmViewerProjection): T {
	if (projection.viewerIsStaff) return dto
	return {
		...dto,
		senderId: projectDmUserId(dto.senderId, projection),
		replyTo: dto.replyTo
			? { ...dto.replyTo, senderId: projectDmUserId(dto.replyTo.senderId, projection) }
			: (dto.replyTo ?? null),
	}
}
