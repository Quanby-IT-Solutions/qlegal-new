import {
	BadRequestException,
	ForbiddenException,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { createHash, randomBytes } from "node:crypto"
import { and, desc, eq, gt, inArray, isNull, notInArray, or, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import type {
	EnterpriseBooking,
	EnterpriseBookingList,
	EnterpriseInFlight,
	EnterpriseLinkImpact,
	EnterpriseLinkInvite,
	EnterpriseLinkInviteResolve,
} from "@repo/contracts"
import {
	appointments,
	clientProfiles,
	documentReviewRequests,
	enpProfiles,
	enterpriseLinkInvites,
	subOrgs,
	users,
} from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl } from "@/config/env.config"

import { enpInAnyFirm, pruneEnterprisePool } from "../sub-orgs/lib/firm-scope"
import { EnterprisesService } from "./enterprises.service"
import {
	fitsMaxDepth,
	isSameOrDescendantPath,
	normalizeEnterprisePath,
	rootIdFromPath,
	subtreeExtraLevels,
} from "./lib/enterprise-tree"

export const ENTERPRISE_LINK_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000

/** Appointment statuses that still count as in progress for unlink warnings. */
const IN_FLIGHT_APPOINTMENT_STATUSES = ["pending", "quote_sent", "confirmed", "in_session"] as const
/** Review statuses that are still open with an assigned notary. */
const IN_FLIGHT_REVIEW_STATUSES = ["pending", "quote_sent"] as const

const BOOKING_FILTER_STATUSES = {
	in_progress: ["pending", "quote_sent", "confirmed", "in_session"],
	completed: ["ended"],
} as const

type TreeNode = { id: string; parentId: string | null; path: string; status: string; name: string }
type LinkInviteRow = typeof enterpriseLinkInvites.$inferSelect

export function hashEnterpriseLinkToken(token: string): string {
	return createHash("sha256").update(token.trim()).digest("hex")
}

function newEnterpriseLinkToken(): { token: string; tokenHash: string } {
	const token = randomBytes(32).toString("base64url")
	return { token, tokenHash: hashEnterpriseLinkToken(token) }
}

/** Ancestors of a path (root first), excluding the node itself. */
export function ancestorIdsFromPath(path: string): string[] {
	const parts = path.split("/").filter(Boolean)
	return parts.slice(0, -1)
}

/**
 * T-014: department linking (invites, accept, unlink), link impact, and the enterprise admin
 * bookings list. Tree moves always go through {@link EnterprisesService.relocate}, which only
 * changes `parent_id` / `path`; no member (ENP, admin, client) is moved by any method here.
 */
@Injectable()
export class EnterpriseNetworkService {
	private readonly log = new Logger(EnterpriseNetworkService.name)

	constructor(
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		private readonly enterprises: EnterprisesService
	) {}

	// --- Link impact / unlink ------------------------------------------------------------------

	async linkImpact(
		input: { id: string; parentId?: string | null },
		ctx: QlegalSessionContext
	): Promise<EnterpriseLinkImpact> {
		const node = await this.enterprises.requireEnterprise(input.id, ctx)
		const targetParentId = input.parentId?.trim() || null
		const target = targetParentId
			? await this.enterprises.requireEnterprise(targetParentId, ctx)
			: null
		const nodePath = normalizeEnterprisePath(node.path, node.id)
		const subtree = await this.subtree(nodePath)
		const currentParent = node.parentId ? await this.loadNode(node.parentId) : null

		let allowed = true
		let reason: string | null = null
		if (target) {
			const targetPath = normalizeEnterprisePath(target.path, target.id)
			const extra = subtreeExtraLevels(
				nodePath,
				subtree.filter(n => n.id !== node.id).map(n => n.path)
			)
			if (target.id === node.id || isSameOrDescendantPath(nodePath, targetPath)) {
				allowed = false
				reason = "This move would create a cycle."
			} else if (target.status !== "active") {
				allowed = false
				reason = "Choose an active enterprise."
			} else if (!fitsMaxDepth(targetPath, extra)) {
				allowed = false
				reason = "This move would go deeper than 3 levels."
			}
		} else if (!node.parentId) {
			allowed = false
			reason = "This enterprise is already a root enterprise."
		} else if (!this.canUnlink(node, ctx)) {
			allowed = false
			reason = "You can't unlink this enterprise."
		}

		// Clients who gain (link) or lose (unlink) the child's notaries: clients of the receiving
		// parent and its ancestors, because the pool flows down only.
		const receiver = target ?? currentParent
		const receiverIds = receiver
			? [...ancestorIdsFromPath(normalizeEnterprisePath(receiver.path, receiver.id)), receiver.id]
			: []
		const notaryFirmIds = pruneEnterprisePool(
			{ id: node.id, path: nodePath, status: node.status },
			subtree.filter(n => n.id !== node.id)
		)
		const [clientCount, notaryCount, inFlight] = await Promise.all([
			this.countClients(receiverIds),
			this.countEnps(notaryFirmIds),
			currentParent && (!target || target.id !== currentParent.id)
				? this.inFlightCounts(subtree.map(n => n.id))
				: Promise.resolve({ appointments: 0, reviews: 0 }),
		])

		return {
			childId: node.id,
			childName: node.name,
			parentId: target?.id ?? null,
			parentName: target?.name ?? null,
			currentParentId: currentParent?.id ?? null,
			currentParentName: currentParent?.name ?? null,
			clientCount,
			notaryCount,
			inFlight,
			allowed,
			reason,
		}
	}

	/**
	 * Make an enterprise a root. Platform admins may unlink any node; an enterprise admin may
	 * leave (they own the child) or release (the parent is in their tree). In-flight
	 * `enterprise_pool` jobs are counted, audited and allowed to finish (Q6 A).
	 */
	async unlink(
		input: { id: string },
		actorUserId: string,
		ctx: QlegalSessionContext
	): Promise<{ ok: true; inFlight: EnterpriseInFlight }> {
		const node = await this.enterprises.requireEnterprise(input.id, ctx)
		if (!node.parentId) {
			throw new BadRequestException("This enterprise is not under a parent")
		}
		if (!this.canUnlink(node, ctx)) {
			throw new ForbiddenException("You can't unlink this enterprise")
		}
		const subtree = await this.subtree(normalizeEnterprisePath(node.path, node.id))
		const inFlight = await this.inFlightCounts(subtree.map(n => n.id))
		const result = await this.enterprises.relocate({ nodeId: node.id, parentId: null })
		const mode = this.enterprises.isPlatform(ctx)
			? "platform"
			: node.ownerId === ctx.userId
				? "leave"
				: "release"
		const payload = { fromParentId: result.fromParentId, mode, inFlight }
		await this.enterprises.audit(actorUserId, "enterprise_unlinked", node.id, payload)
		if (result.fromParentId) {
			await this.enterprises.audit(actorUserId, "enterprise_child_unlinked", result.fromParentId, {
				childId: node.id,
				mode,
				inFlight,
			})
		}
		return { ok: true, inFlight }
	}

	private canUnlink(node: { ownerId: string; parentId: string | null }, ctx: QlegalSessionContext) {
		if (this.enterprises.isPlatform(ctx)) return true
		if (node.ownerId === ctx.userId) return true
		return Boolean(node.parentId && (this.enterprises.scopeIds(ctx) ?? []).includes(node.parentId))
	}

	// --- Link invites --------------------------------------------------------------------------

	async listLinkInvites(
		parentId: string,
		ctx: QlegalSessionContext
	): Promise<EnterpriseLinkInvite[]> {
		const parent = await this.enterprises.requireEnterprise(parentId, ctx)
		const rows = await db
			.select()
			.from(enterpriseLinkInvites)
			.where(eq(enterpriseLinkInvites.parentSubOrgId, parent.id))
			.orderBy(desc(enterpriseLinkInvites.createdAt))
		return this.toInviteDtos(rows)
	}

	async createLinkInvite(
		input: { parentId: string; email: string },
		actorUserId: string,
		ctx: QlegalSessionContext
	): Promise<EnterpriseLinkInvite> {
		const parent = await this.enterprises.requireActiveEnterprise(input.parentId, ctx)
		const email = input.email.trim().toLowerCase()
		const child = await this.inviteeRoot(email, parent)
		const { token, tokenHash } = newEnterpriseLinkToken()
		const now = new Date()
		let row: LinkInviteRow | undefined
		try {
			;[row] = await db
				.insert(enterpriseLinkInvites)
				.values({
					parentSubOrgId: parent.id,
					childSubOrgId: child.id,
					inviteeEmail: email,
					tokenHash,
					status: "pending",
					expiresAt: new Date(now.getTime() + ENTERPRISE_LINK_INVITE_TTL_MS),
					requestedByUserId: actorUserId,
					createdAt: now,
					updatedAt: now,
				})
				.returning()
		} catch (error) {
			if (hasPgCode(error, "23505")) {
				throw new BadRequestException(
					"A pending invite already exists for this email. Resend or cancel it instead."
				)
			}
			throw error
		}
		if (!row) throw new Error("Failed to create link invite")
		await this.sendLinkInviteEmail(email, parent.name, token)
		await this.enterprises.audit(actorUserId, "enterprise_link_invite_sent", parent.id, {
			inviteId: row.id,
			childId: child.id,
		})
		const [dto] = await this.toInviteDtos([row])
		return dto!
	}

	async resendLinkInvite(
		inviteId: string,
		actorUserId: string,
		ctx: QlegalSessionContext
	): Promise<EnterpriseLinkInvite> {
		const invite = await this.requireManagedInvite(inviteId, ctx)
		if (invite.status !== "pending") {
			throw new BadRequestException("This invite is no longer pending")
		}
		const parent = await this.enterprises.requireActiveEnterprise(invite.parentSubOrgId, ctx)
		const { token, tokenHash } = newEnterpriseLinkToken()
		const now = new Date()
		const [row] = await db
			.update(enterpriseLinkInvites)
			.set({
				tokenHash,
				expiresAt: new Date(now.getTime() + ENTERPRISE_LINK_INVITE_TTL_MS),
				updatedAt: now,
			})
			.where(
				and(eq(enterpriseLinkInvites.id, invite.id), eq(enterpriseLinkInvites.status, "pending"))
			)
			.returning()
		if (!row) throw new BadRequestException("This invite is no longer pending")
		await this.sendLinkInviteEmail(row.inviteeEmail, parent.name, token)
		await this.enterprises.audit(actorUserId, "enterprise_link_invite_resent", parent.id, {
			inviteId: row.id,
		})
		const [dto] = await this.toInviteDtos([row])
		return dto!
	}

	async cancelLinkInvite(
		inviteId: string,
		actorUserId: string,
		ctx: QlegalSessionContext
	): Promise<EnterpriseLinkInvite> {
		const invite = await this.requireManagedInvite(inviteId, ctx)
		if (invite.status !== "pending") {
			throw new BadRequestException("This invite is no longer pending")
		}
		const now = new Date()
		const [row] = await db
			.update(enterpriseLinkInvites)
			.set({ status: "cancelled", decidedByUserId: actorUserId, decidedAt: now, updatedAt: now })
			.where(
				and(eq(enterpriseLinkInvites.id, invite.id), eq(enterpriseLinkInvites.status, "pending"))
			)
			.returning()
		if (!row) throw new BadRequestException("This invite is no longer pending")
		await this.enterprises.audit(
			actorUserId,
			"enterprise_link_invite_cancelled",
			row.parentSubOrgId,
			{
				inviteId: row.id,
			}
		)
		const [dto] = await this.toInviteDtos([row])
		return dto!
	}

	/** Signed-in only: names are shown only to a session, never to an anonymous token holder. */
	async resolveLinkInvite(token: string, userId: string): Promise<EnterpriseLinkInviteResolve> {
		const invite = await this.inviteByToken(token)
		const parent = await this.loadNode(invite.parentSubOrgId)
		const status = this.effectiveStatus(invite)
		const check = await this.acceptCheck(invite, userId)
		return {
			parentName: parent?.name ?? "Enterprise",
			status,
			expiresAt: invite.expiresAt.toISOString(),
			childId: check.child?.id ?? null,
			childName: check.child?.name ?? null,
			canAccept: check.ok,
			reason: check.ok ? null : check.reason,
		}
	}

	async acceptLinkInvite(
		token: string,
		userId: string
	): Promise<{ ok: true; parentName: string; childName: string | null }> {
		const invite = await this.inviteByToken(token)
		const check = await this.acceptCheck(invite, userId)
		if (!check.ok || !check.child) {
			throw new BadRequestException(check.reason ?? "This invite is no longer valid.")
		}
		const child = check.child
		const parent = await this.loadNode(invite.parentSubOrgId)
		await this.enterprises.relocate(
			{ nodeId: child.id, parentId: invite.parentSubOrgId },
			{
				requireRoot: true,
				inTx: async tx => {
					// Re-check the invite under the same transaction so two accepts can't both win.
					const now = new Date()
					const [claimed] = await tx
						.update(enterpriseLinkInvites)
						.set({
							status: "accepted",
							childSubOrgId: child.id,
							decidedByUserId: userId,
							decidedAt: now,
							updatedAt: now,
						})
						.where(
							and(
								eq(enterpriseLinkInvites.id, invite.id),
								eq(enterpriseLinkInvites.status, "pending"),
								// JS clock, like every other expiry check here (timestamps are stored without a zone).
								gt(enterpriseLinkInvites.expiresAt, now)
							)
						)
						.returning({ id: enterpriseLinkInvites.id })
					if (!claimed) throw new BadRequestException("This invite is no longer valid.")
				},
			}
		)
		await this.enterprises.audit(userId, "enterprise_linked", child.id, {
			parentId: invite.parentSubOrgId,
			inviteId: invite.id,
		})
		await this.enterprises.audit(userId, "enterprise_child_linked", invite.parentSubOrgId, {
			childId: child.id,
			inviteId: invite.id,
		})
		return { ok: true, parentName: parent?.name ?? "Enterprise", childName: child.name }
	}

	async declineLinkInvite(
		token: string,
		userId: string
	): Promise<{ ok: true; parentName: string; childName: string | null }> {
		const invite = await this.inviteByToken(token)
		if (this.effectiveStatus(invite) !== "pending") {
			throw new BadRequestException("This invite is no longer valid.")
		}
		const caller = await this.userEmail(userId)
		if (!caller || caller !== invite.inviteeEmail.trim().toLowerCase()) {
			throw new ForbiddenException("This invite is for another account.")
		}
		const now = new Date()
		await db
			.update(enterpriseLinkInvites)
			.set({ status: "declined", decidedByUserId: userId, decidedAt: now, updatedAt: now })
			.where(
				and(eq(enterpriseLinkInvites.id, invite.id), eq(enterpriseLinkInvites.status, "pending"))
			)
		const parent = await this.loadNode(invite.parentSubOrgId)
		const child = invite.childSubOrgId ? await this.loadNode(invite.childSubOrgId) : null
		await this.enterprises.audit(userId, "enterprise_link_invite_declined", invite.parentSubOrgId, {
			inviteId: invite.id,
		})
		return { ok: true, parentName: parent?.name ?? "Enterprise", childName: child?.name ?? null }
	}

	private async acceptCheck(
		invite: LinkInviteRow,
		userId: string
	): Promise<{ ok: boolean; reason: string | null; child: TreeNode | null }> {
		const status = this.effectiveStatus(invite)
		if (status === "expired") return { ok: false, reason: "This invite has expired.", child: null }
		if (status !== "pending") {
			return { ok: false, reason: "This invite is no longer valid.", child: null }
		}
		const callerEmail = await this.userEmail(userId)
		if (!callerEmail || callerEmail !== invite.inviteeEmail.trim().toLowerCase()) {
			return {
				ok: false,
				reason: `This invite is for the owner of a root enterprise. You're signed in as ${callerEmail ?? "another account"}.`,
				child: null,
			}
		}
		const parent = await this.loadNode(invite.parentSubOrgId)
		if (!parent) return { ok: false, reason: "This invite is no longer valid.", child: null }
		const roots = await this.ownedRoots(userId)
		const child =
			roots.find(root => root.id === invite.childSubOrgId) ??
			(roots.length === 1 ? roots[0]! : null)
		if (!child) {
			return {
				ok: false,
				reason: "This invite is for the owner of a root enterprise.",
				child: null,
			}
		}
		const reason = await this.linkProblem(child, parent)
		return { ok: !reason, reason, child }
	}

	/** Why `child` can't be linked under `parent` right now, or null. */
	private async linkProblem(child: TreeNode, parent: TreeNode): Promise<string | null> {
		if (child.parentId) return "Only a root enterprise can be linked."
		if (parent.status !== "active") return "This enterprise is not accepting departments."
		if (child.status !== "active") return "Only an active enterprise can be linked."
		if (rootIdFromPath(parent.path) === child.id) return "This enterprise is already in your tree."
		const subtree = await this.subtree(child.path)
		const extra = subtreeExtraLevels(
			child.path,
			subtree.filter(n => n.id !== child.id).map(n => n.path)
		)
		if (!fitsMaxDepth(parent.path, extra)) return "This link would go deeper than 3 levels."
		return null
	}

	private async inviteeRoot(email: string, parent: { id: string; path: string | null }) {
		const [invitee] = await db
			.select({ id: users.id })
			.from(users)
			.where(and(sql`lower(${users.email}) = ${email}`, isNull(users.deletedAt)))
			.limit(1)
		const roots = invitee ? await this.ownedRoots(invitee.id) : []
		if (roots.length === 0) {
			throw new BadRequestException("No root enterprise is registered to this admin email.")
		}
		const parentNode = await this.loadNode(parent.id)
		if (!parentNode) throw new NotFoundException("Enterprise not found")
		let lastProblem: string | null = null
		for (const root of roots) {
			const problem = await this.linkProblem(root, parentNode)
			if (!problem) return root
			lastProblem = problem
		}
		throw new BadRequestException(lastProblem ?? "This enterprise can't be linked.")
	}

	private async ownedRoots(userId: string): Promise<TreeNode[]> {
		const rows = await db
			.select({
				id: subOrgs.id,
				parentId: subOrgs.parentId,
				path: subOrgs.path,
				status: subOrgs.status,
				name: subOrgs.name,
			})
			.from(subOrgs)
			.where(
				and(
					eq(subOrgs.ownerId, userId),
					eq(subOrgs.kind, "firm"),
					isNull(subOrgs.parentId),
					isNull(subOrgs.deletedAt)
				)
			)
		return rows.map(row => ({ ...row, path: normalizeEnterprisePath(row.path, row.id) }))
	}

	private async requireManagedInvite(inviteId: string, ctx: QlegalSessionContext) {
		const [invite] = await db
			.select()
			.from(enterpriseLinkInvites)
			.where(eq(enterpriseLinkInvites.id, inviteId.trim()))
			.limit(1)
		if (!invite) throw new NotFoundException("Invite not found")
		await this.enterprises.requireEnterprise(invite.parentSubOrgId, ctx)
		return invite
	}

	private async inviteByToken(token: string): Promise<LinkInviteRow> {
		const trimmed = token.trim()
		if (!trimmed) throw new NotFoundException("This invite is no longer valid.")
		const [invite] = await db
			.select()
			.from(enterpriseLinkInvites)
			.where(eq(enterpriseLinkInvites.tokenHash, hashEnterpriseLinkToken(trimmed)))
			.limit(1)
		if (!invite) throw new NotFoundException("This invite is no longer valid.")
		return invite
	}

	private effectiveStatus(invite: LinkInviteRow): LinkInviteRow["status"] {
		if (invite.status === "pending" && invite.expiresAt.getTime() <= Date.now()) return "expired"
		return invite.status
	}

	private async toInviteDtos(rows: LinkInviteRow[]): Promise<EnterpriseLinkInvite[]> {
		const ids = [
			...new Set(
				rows.flatMap(row => [row.parentSubOrgId, row.childSubOrgId]).filter(Boolean) as string[]
			),
		]
		const names = new Map<string, string>()
		if (ids.length > 0) {
			const orgRows = await db
				.select({ id: subOrgs.id, name: subOrgs.name })
				.from(subOrgs)
				.where(inArray(subOrgs.id, ids))
			for (const row of orgRows) names.set(row.id, row.name)
		}
		return rows.map(row => ({
			id: row.id,
			parentId: row.parentSubOrgId,
			parentName: names.get(row.parentSubOrgId) ?? "Enterprise",
			childId: row.childSubOrgId,
			childName: row.childSubOrgId ? (names.get(row.childSubOrgId) ?? null) : null,
			inviteeEmail: row.inviteeEmail,
			status: this.effectiveStatus(row),
			expiresAt: row.expiresAt.toISOString(),
			createdAt: row.createdAt.toISOString(),
			decidedAt: row.decidedAt?.toISOString() ?? null,
		}))
	}

	private async sendLinkInviteEmail(email: string, parentName: string, token: string) {
		try {
			await this.email.sendTransactional(email, "enterprise_link_invite", {
				parentName,
				inviteUrl: `${publicAppUrl()}/join/enterprise-link/${token}`,
			})
		} catch (error) {
			this.log.warn(
				`Failed to send enterprise link invite: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	// --- Bookings ------------------------------------------------------------------------------

	/**
	 * `/admin/bookings`. Company side (client workspace in the caller's tree) may include the
	 * client email. Department side (the caller's notaries serving clients of an ancestor) gets
	 * booking fields only: never client email, phone or KYC (Q10 A, AC-13).
	 */
	async listBookings(
		input: { filter?: "all" | "in_progress" | "completed" },
		ctx: QlegalSessionContext
	): Promise<EnterpriseBookingList> {
		const platform = this.enterprises.isPlatform(ctx)
		const scope = platform ? null : await this.firmScope(this.enterprises.scopeIds(ctx) ?? [])
		if (scope && scope.length === 0) {
			return { departmentView: false, parentName: null, items: [] }
		}
		const statuses =
			input.filter && input.filter !== "all" ? [...BOOKING_FILTER_STATUSES[input.filter]] : null

		const workspaceOrg = alias(subOrgs, "booking_workspace_org")
		const enpFirmOrg = alias(subOrgs, "booking_enp_firm_org")
		const scopeClause = scope
			? or(
					inArray(appointments.workspaceSubOrgId, scope),
					and(
						inArray(appointments.enpFirmSubOrgId, scope),
						eq(appointments.pairingBasis, "enterprise_pool")
					)
				)
			: sql`${appointments.workspaceSubOrgId} is not null`
		const rows = await db
			.select({
				id: appointments.id,
				workspaceSubOrgId: appointments.workspaceSubOrgId,
				enpFirmSubOrgId: appointments.enpFirmSubOrgId,
				pairingBasis: appointments.pairingBasis,
				scheduledAt: appointments.scheduledAt,
				status: appointments.status,
				notarizationType: appointments.notarizationType,
				clientUserId: appointments.clientUserId,
				enpUserId: appointments.enpUserId,
				companyName: workspaceOrg.name,
				workspaceKind: workspaceOrg.kind,
				notaryEnterpriseName: enpFirmOrg.name,
			})
			.from(appointments)
			.leftJoin(workspaceOrg, eq(appointments.workspaceSubOrgId, workspaceOrg.id))
			.leftJoin(enpFirmOrg, eq(appointments.enpFirmSubOrgId, enpFirmOrg.id))
			.where(and(scopeClause, statuses ? inArray(appointments.status, statuses) : undefined))
			.orderBy(desc(appointments.scheduledAt))
			.limit(500)

		const firmRows = rows.filter(row => platform || row.workspaceKind === "firm")
		const clientIds = [...new Set(firmRows.map(row => row.clientUserId))]
		const enpIds = [...new Set(firmRows.map(row => row.enpUserId))]
		const [clientInfo, enpNames] = await Promise.all([
			this.clientInfo(clientIds),
			this.enpNames(enpIds),
		])

		const items: EnterpriseBooking[] = firmRows.map(row => {
			const companySide =
				platform || Boolean(row.workspaceSubOrgId && scope?.includes(row.workspaceSubOrgId))
			const client = clientInfo.get(row.clientUserId)
			return {
				id: row.id,
				clientName: client?.name ?? "Client",
				clientEmail: companySide ? (client?.email ?? null) : null,
				notaryName: enpNames.get(row.enpUserId) ?? "Notary",
				scheduledAt: row.scheduledAt.toISOString(),
				status: row.status,
				type: row.notarizationType ?? null,
				companyName: row.companyName ?? null,
				notaryEnterpriseName: row.notaryEnterpriseName ?? null,
				pool: row.pairingBasis === "enterprise_pool",
			}
		})

		let departmentView = false
		let parentName: string | null = null
		if (scope) {
			const owned = await db
				.select({ id: subOrgs.id, parentId: subOrgs.parentId })
				.from(subOrgs)
				.where(
					and(eq(subOrgs.ownerId, ctx.userId), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt))
				)
			const linked = owned.find(row => row.parentId && !scope.includes(row.parentId))
			if (linked?.parentId) {
				departmentView = true
				parentName = (await this.loadNode(linked.parentId))?.name ?? null
			}
		}
		return { departmentView, parentName, items }
	}

	/** Only firm enterprises in the caller's scope (owned + descendants). */
	private async firmScope(ids: string[]): Promise<string[]> {
		if (ids.length === 0) return []
		const rows = await db
			.select({ id: subOrgs.id })
			.from(subOrgs)
			.where(and(inArray(subOrgs.id, ids), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
		return rows.map(row => row.id)
	}

	private async clientInfo(userIds: string[]) {
		const map = new Map<string, { name: string; email: string }>()
		if (userIds.length === 0) return map
		const rows = await db
			.select({
				id: users.id,
				email: users.email,
				userName: users.name,
				firstName: clientProfiles.firstName,
				lastName: clientProfiles.lastName,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.where(inArray(users.id, userIds))
		for (const row of rows) {
			const name =
				[row.firstName, row.lastName].filter(Boolean).join(" ").trim() ||
				row.userName?.trim() ||
				"Client"
			map.set(row.id, { name, email: row.email })
		}
		return map
	}

	private async enpNames(userIds: string[]) {
		const map = new Map<string, string>()
		if (userIds.length === 0) return map
		const rows = await db
			.select({
				id: users.id,
				userName: users.name,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
			})
			.from(users)
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(inArray(users.id, userIds))
		for (const row of rows) {
			const name =
				[row.firstName, row.lastName].filter(Boolean).join(" ").trim() ||
				row.userName?.trim() ||
				"Notary"
			map.set(row.id, name)
		}
		return map
	}

	// --- Shared helpers ------------------------------------------------------------------------

	private async loadNode(id: string): Promise<TreeNode | null> {
		const [row] = await db
			.select({
				id: subOrgs.id,
				parentId: subOrgs.parentId,
				path: subOrgs.path,
				status: subOrgs.status,
				name: subOrgs.name,
			})
			.from(subOrgs)
			.where(and(eq(subOrgs.id, id), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
			.limit(1)
		return row ? { ...row, path: normalizeEnterprisePath(row.path, row.id) } : null
	}

	/** The node and all its descendants. */
	private async subtree(path: string): Promise<TreeNode[]> {
		const rows = await db
			.select({
				id: subOrgs.id,
				parentId: subOrgs.parentId,
				path: subOrgs.path,
				status: subOrgs.status,
				name: subOrgs.name,
			})
			.from(subOrgs)
			.where(
				and(
					or(eq(subOrgs.path, path), sql`${subOrgs.path} like ${`${path}/%`}`),
					eq(subOrgs.kind, "firm"),
					isNull(subOrgs.deletedAt)
				)
			)
		return rows.map(row => ({ ...row, path: normalizeEnterprisePath(row.path, row.id) }))
	}

	private async countClients(firmIds: string[]): Promise<number> {
		if (firmIds.length === 0) return 0
		const [row] = await db
			.select({ n: sql<number>`count(*)::int` })
			.from(clientProfiles)
			.innerJoin(users, eq(clientProfiles.userId, users.id))
			.where(and(inArray(clientProfiles.firmSubOrgId, firmIds), isNull(users.deletedAt)))
		return Number(row?.n ?? 0)
	}

	private async countEnps(firmIds: string[]): Promise<number> {
		if (firmIds.length === 0) return 0
		const [row] = await db
			.select({ n: sql<number>`count(*)::int` })
			.from(enpProfiles)
			.innerJoin(users, eq(enpProfiles.userId, users.id))
			.where(and(enpInAnyFirm(firmIds), isNull(users.deletedAt)))
		return Number(row?.n ?? 0)
	}

	/**
	 * In-progress `enterprise_pool` jobs where the notary's firm is in the subtree and the
	 * client's workspace is outside it (i.e. with the parent side).
	 */
	async inFlightCounts(subtreeIds: string[]): Promise<EnterpriseInFlight> {
		if (subtreeIds.length === 0) return { appointments: 0, reviews: 0 }
		const [appt, review] = await Promise.all([
			db
				.select({ n: sql<number>`count(*)::int` })
				.from(appointments)
				.where(
					and(
						inArray(appointments.enpFirmSubOrgId, subtreeIds),
						eq(appointments.pairingBasis, "enterprise_pool"),
						inArray(appointments.status, [...IN_FLIGHT_APPOINTMENT_STATUSES]),
						notInArray(appointments.workspaceSubOrgId, subtreeIds)
					)
				),
			db
				.select({ n: sql<number>`count(*)::int` })
				.from(documentReviewRequests)
				.where(
					and(
						inArray(documentReviewRequests.enpFirmSubOrgId, subtreeIds),
						eq(documentReviewRequests.pairingBasis, "enterprise_pool"),
						inArray(documentReviewRequests.status, [...IN_FLIGHT_REVIEW_STATUSES]),
						notInArray(documentReviewRequests.workspaceSubOrgId, subtreeIds)
					)
				),
		])
		return { appointments: Number(appt[0]?.n ?? 0), reviews: Number(review[0]?.n ?? 0) }
	}

	private async userEmail(userId: string): Promise<string | null> {
		const [row] = await db
			.select({ email: users.email })
			.from(users)
			.where(and(eq(users.id, userId), isNull(users.deletedAt)))
			.limit(1)
		return row?.email.trim().toLowerCase() ?? null
	}
}

function hasPgCode(error: unknown, code: string): boolean {
	const seen = new Set<unknown>()
	let current: unknown = error
	while (current && typeof current === "object" && !seen.has(current)) {
		seen.add(current)
		if ("code" in current && (current as { code?: string }).code === code) return true
		current = "cause" in current ? (current as { cause?: unknown }).cause : undefined
	}
	return false
}
