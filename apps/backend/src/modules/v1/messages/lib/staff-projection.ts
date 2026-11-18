import type { users } from "@repo/db/schema"

import {
	QUANBY_TECH_SUPPORT_DISPLAY_NAME,
	resolveSupportPeerDisplayName,
} from "./support-peer-display"

type PlatformRole = (typeof users.$inferSelect)["platformRole"]

/**
 * T-009 Fix A: the id a non-staff viewer sees for every super admin ("QLegal Tech Team").
 * Clients never receive a staff member's user id, name or email; `openConversation` and
 * `getPeerProfile` accept this id and resolve it on the server.
 */
export const QLEGAL_TEAM_PEER_ID = "qlegal-tech-team"

/**
 * T-009 M3 (Ken): every desk answers non-staff viewers under one stable alias id, the same for
 * every client, exactly like "QLegal Tech Team". Desk accounts are the platform roles that have
 * a support-desk presentation (`supportPeerPresentation`): super_admin, admin (ENA), sales,
 * accounting and warehouse. Display names stay the desk labels; desks never show an email.
 */
export const DESK_ALIAS_BY_ROLE = {
	super_admin: QLEGAL_TEAM_PEER_ID,
	admin: "qlegal-ena-desk",
	sales: "qlegal-sales-desk",
	accounting: "qlegal-accounting-desk",
	warehouse: "qlegal-warehouse-desk",
} as const satisfies Partial<Record<NonNullable<PlatformRole>, string>>

export type DeskRole = keyof typeof DESK_ALIAS_BY_ROLE
export type DeskAliasId = (typeof DESK_ALIAS_BY_ROLE)[DeskRole]

const DESK_ROLE_BY_ALIAS = new Map<string, DeskRole>(
	(Object.entries(DESK_ALIAS_BY_ROLE) as [DeskRole, string][]).map(([role, id]) => [id, role])
)

/** The desk alias for a platform role, or null when the role isn't a desk. */
export function deskAliasForRole(role: PlatformRole | null | undefined): DeskAliasId | null {
	// T-008 §6.2: the Operations Admin answers clients as the same "QLegal Tech Team" as super
	// admins (it isn't a desk of its own, so the alias still resolves back to super_admin).
	if (role === "maxwell") return QLEGAL_TEAM_PEER_ID
	if (!role || !Object.prototype.hasOwnProperty.call(DESK_ALIAS_BY_ROLE, role)) return null
	return DESK_ALIAS_BY_ROLE[role as DeskRole]
}

/** The desk role behind an alias id, or null when `id` isn't a desk alias. */
export function deskRoleForAlias(id: string | null | undefined): DeskRole | null {
	return id ? (DESK_ROLE_BY_ALIAS.get(id) ?? null) : null
}

export function isDeskAliasId(id: string | null | undefined): boolean {
	return deskRoleForAlias(id) !== null
}

export function isDeskPlatformRole(role: PlatformRole | null | undefined): boolean {
	return deskAliasForRole(role) !== null
}

export function isQlegalTeamPeerId(id: string | null | undefined): boolean {
	return id === QLEGAL_TEAM_PEER_ID
}

/**
 * Any platform role (operators, desks) is staff; ENPs, lawyers and clients are not.
 *
 * T-009 M1 (Ken, 2026-11-17): `sub_org_admin` and `secretary` stay staff and keep the full
 * (unprojected) view. Don't narrow this without a new decision; `staff-projection.spec.ts` pins
 * it.
 */
export function isStaffPlatformRole(role: PlatformRole | null | undefined): boolean {
	return Boolean(role) && role !== "none"
}

/** Super admins and Operations Admins answer as one team toward non-staff viewers (T-008). */
export function isTeamPlatformRole(role: PlatformRole | null | undefined): boolean {
	return role === "super_admin" || role === "maxwell"
}

/**
 * What one viewer may see of the users in a conversation. Staff viewers see everything as
 * stored; non-staff viewers get a desk alias id for every desk account and no staff email.
 */
export type DmViewerProjection = {
	viewerIsStaff: boolean
	/** Desk account user id -> its desk alias id (non-staff viewers only). */
	aliasByUserId: ReadonlyMap<string, DeskAliasId>
	/**
	 * T-008 (Ken): set for a customer-side viewer of a team thread. Everyone else in the thread is
	 * the team side and shows the team name, whatever their current role.
	 */
	teamThreadCustomerUserId?: string | null
}

export const STAFF_VIEW: DmViewerProjection = { viewerIsStaff: true, aliasByUserId: new Map() }

/**
 * T-009 L1: the fail-closed default. A caller that doesn't say who is looking gets the client
 * view (never the staff view). It knows no roles, so it aliases nothing by itself; callers that
 * map user ids must build a real projection (`buildDmViewerProjection`).
 */
export const CLIENT_VIEW: DmViewerProjection = { viewerIsStaff: false, aliasByUserId: new Map() }

/** The fields of a conversation that decide a team thread's audiences (T-008). */
export type DmAudienceConversation = {
	kind?: "direct" | "team" | null
	customerUserId?: string | null
}

/**
 * T-008 (Ken, 2026-11-17): in a team thread only current team staff (super_admin, Operations
 * Admin) on the team side see the staff view. Everyone else, including a firm `sub_org_admin` or
 * `secretary` customer, sees exactly what any client sees. Direct threads keep T-009 M1.
 */
export function isTeamThreadStaffViewer(
	viewerUserId: string,
	role: PlatformRole | null | undefined,
	conv: DmAudienceConversation
): boolean {
	return viewerUserId !== conv.customerUserId && isTeamPlatformRole(role)
}

/** Whether `viewerUserId` gets the staff view of `conv` (no conversation: T-009 M1 rule). */
export function isDmStaffAudience(
	viewerUserId: string,
	role: PlatformRole | null | undefined,
	conv?: DmAudienceConversation
): boolean {
	return conv?.kind === "team"
		? isTeamThreadStaffViewer(viewerUserId, role, conv)
		: isStaffPlatformRole(role)
}

export function buildDmViewerProjection(
	viewerUserId: string,
	rolesByUserId: ReadonlyMap<string, PlatformRole | null | undefined>,
	conv?: DmAudienceConversation
): DmViewerProjection {
	if (isDmStaffAudience(viewerUserId, rolesByUserId.get(viewerUserId), conv)) return STAFF_VIEW
	const aliasByUserId = new Map<string, DeskAliasId>()
	for (const [id, role] of rolesByUserId) {
		// T-008 (Ken): in a team thread every team-side id is the team, whatever its current role
		// (a demoted or non-desk teammate included).
		const alias =
			conv?.kind === "team" && id !== conv.customerUserId
				? QLEGAL_TEAM_PEER_ID
				: deskAliasForRole(role)
		if (id !== viewerUserId && alias) aliasByUserId.set(id, alias)
	}
	return conv?.kind === "team"
		? { viewerIsStaff: false, aliasByUserId, teamThreadCustomerUserId: conv.customerUserId ?? null }
		: { viewerIsStaff: false, aliasByUserId }
}

/** Whether `id` is a team-side sender for this customer-side team-thread viewer (T-008). */
export function isTeamSideForCustomerView(
	id: string | null | undefined,
	projection: DmViewerProjection
): boolean {
	return (
		!projection.viewerIsStaff &&
		projection.teamThreadCustomerUserId !== undefined &&
		Boolean(id) &&
		id !== projection.teamThreadCustomerUserId
	)
}

/** A display name for one viewer: a team-side sender in a team thread is always the team. */
export function projectDmDisplayName(
	id: string | null | undefined,
	name: string,
	projection: DmViewerProjection
): string {
	return isTeamSideForCustomerView(id, projection) ? QUANBY_TECH_SUPPORT_DISPLAY_NAME : name
}

export function projectDmUserId(id: string, projection: DmViewerProjection): string {
	if (projection.viewerIsStaff) return id
	return projection.aliasByUserId.get(id) ?? id
}

/**
 * A staff member's email is never shown to a non-staff viewer. Fails closed (T-009): a non-staff
 * viewer gets the email only when the peer's platform role is exactly `"none"`; any staff role,
 * an unknown role, null or undefined returns null.
 */
export function projectDmPeerEmail(
	email: string,
	peerRole: PlatformRole | null | undefined,
	projection: DmViewerProjection
): string | null {
	if (projection.viewerIsStaff) return email
	return peerRole === "none" ? email : null
}

/** The name a non-staff viewer sees for a sender: desks by their desk name, never a person. */
export function projectDmSenderName(
	rawName: string | null | undefined,
	senderRole: PlatformRole | null | undefined,
	fallback = "User"
): string {
	return resolveSupportPeerDisplayName(senderRole, rawName?.trim() || fallback)
}

type MessageLike = {
	senderId: string
	senderName?: string
	replyTo?: { senderId: string; senderName?: string } | null
}

/**
 * Re-labels sender ids in a message DTO (and its reply quote) for one viewer. In a team thread a
 * customer-side viewer also sees every team-side sender under the team name (T-008).
 */
export function projectDmMessage<T extends MessageLike>(dto: T, projection: DmViewerProjection): T {
	if (projection.viewerIsStaff) return dto
	const named = <N extends { senderId: string; senderName?: string }>(item: N): N =>
		item.senderName === undefined
			? item
			: { ...item, senderName: projectDmDisplayName(item.senderId, item.senderName, projection) }
	return {
		...named(dto),
		senderId: projectDmUserId(dto.senderId, projection),
		replyTo: dto.replyTo
			? { ...named(dto.replyTo), senderId: projectDmUserId(dto.replyTo.senderId, projection) }
			: (dto.replyTo ?? null),
	}
}

/**
 * T-009 L2: what a real desk id from a non-staff viewer resolves to. No user has this id, so
 * every later step behaves exactly as for any unknown id.
 */
export const UNKNOWN_PEER_USER_ID = "unknown-peer"

type ConversationLike = {
	id: string
	participantIds: string[]
	unreadCount: number
	lastMessageAt: string | null
}

/**
 * T-009 L3: a non-staff viewer may have threads with several accounts of one desk (e.g. two
 * super admins). They all show as the same alias, so the list returns ONE conversation per desk,
 * carrying the unread total of the group, at the position of the desk's most recent thread.
 * Non-desk conversations pass through untouched.
 *
 * T-009 L-b: nothing is marked read unseen. The row opens the most recent desk thread that still
 * has unread messages (else the most recent one), so after reading it the next unread desk thread
 * comes up; older threads' messages are never hidden behind a cleared badge.
 */
export function groupConversationsByDeskAlias<T extends ConversationLike>(
	conversations: T[],
	viewerUserId: string
): T[] {
	const at = (conv: T) => (conv.lastMessageAt ? Date.parse(conv.lastMessageAt) : 0)
	const slots: (T | { alias: string })[] = []
	const groups = new Map<string, T[]>()
	for (const conv of conversations) {
		const peerId = conv.participantIds.find(id => id !== viewerUserId) ?? null
		if (!peerId || !isDeskAliasId(peerId)) {
			slots.push(conv)
			continue
		}
		const group = groups.get(peerId)
		if (group) {
			group.push(conv)
			continue
		}
		groups.set(peerId, [conv])
		slots.push({ alias: peerId })
	}
	return slots.map(slot => {
		if (!("alias" in slot)) return slot
		const group = [...groups.get(slot.alias)!].sort((a, b) => at(b) - at(a))
		const representative = group.find(conv => conv.unreadCount > 0) ?? group[0]!
		const unreadCount = group.reduce((sum, conv) => sum + conv.unreadCount, 0)
		return { ...representative, unreadCount }
	})
}
