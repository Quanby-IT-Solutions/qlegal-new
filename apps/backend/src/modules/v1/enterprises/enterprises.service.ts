import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { createHash, randomBytes, randomUUID } from "node:crypto"
import { unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { and, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm"

import type {
	CreateEnterpriseInput,
	CreateEnterpriseResult,
	Enterprise,
	EnterpriseEnpInvite,
	EnterpriseEnpTransferConsentState,
	EnterpriseMember,
} from "@repo/contracts"
import {
	accounts,
	auditEvents,
	doconchainSubOrgInvites,
	enpProfiles,
	enterpriseEnpInvites,
	enterpriseEnpTransferConsents,
	subOrgAdminInvites,
	subOrgs,
	users,
} from "@repo/db/schema"
import { findForeignFirmMembership } from "@repo/db/staff-firm-membership"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl } from "@/config/env.config"
import { enterpriseAdminSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"

import { DoconchainInviteService } from "../doconchain-invite/doconchain-invite.service"
import { ORG_LOGO_MAX_BYTES } from "../files/file-buckets"
import { FilesService } from "../files/files.service"
import {
	newSubOrgAdminInviteToken,
	SUB_ORG_ADMIN_INVITE_TTL_MS,
} from "../sub-org-admin-invite/lib/invite-token"
import {
	enpInAnyFirm,
	enpInFirm,
	firmSubOrgIdForEnpUser,
	pruneEnterprisePool,
} from "../sub-orgs/lib/firm-scope"
import {
	depthFromPath,
	ENTERPRISE_MAX_LEVELS,
	enterprisePath,
	fitsMaxDepth,
	isSameOrDescendantPath,
	normalizeEnterprisePath,
	rootIdFromPath,
	subtreeExtraLevels,
} from "./lib/enterprise-tree"

type EnterpriseStatusValue = "active" | "suspended" | "archived"

export type EnterpriseRow = {
	id: string
	parentId: string | null
	path: string | null
	name: string
	address: string | null
	enterpriseTag: "department" | "client" | "partner" | "company" | null
	status: EnterpriseStatusValue
	ownerId: string
	createdAt: Date
}

const PLATFORM_ROLES = new Set(["admin", "super_admin"])

export type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0]

const MAX_DEPTH_MESSAGE = `Enterprises can be nested at most ${ENTERPRISE_MAX_LEVELS} levels deep`
const TREE_CHANGED_MESSAGE = "The enterprise tree changed. Try again."

/** T-014 F3: one-time ENP transfer consent lifetime (same as the other enterprise/client invites). */
export const ENTERPRISE_ENP_TRANSFER_CONSENT_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const ENP_CONSENT_USED_MESSAGE = "This invite link is invalid or has already been used"
export const ENP_CONSENT_EXPIRED_MESSAGE =
	"This invite has expired. Ask the enterprise admin to send a new one."
export const ENP_CONSENT_WRONG_ACCOUNT_MESSAGE = "This invite is for another account."
/** T-014 H1: staff (any platform role, incl. sub_org_admin) never join an enterprise as its ENP. */
export const ENP_JOIN_ONLY_MESSAGE = "This invite is for notaries."
/** T-014 H1: transferMember refuses staff accounts (any platform role) as an enterprise's ENP. */
export const STAFF_NOT_ENP_MESSAGE = "Staff accounts can't be assigned as an enterprise's notary."
/** T-014 H1 (minimal F4): staff never keep a client/ENP firm membership outside their tree. */
export const STAFF_FOREIGN_FIRM_MESSAGE =
	"This person is a client or notary of another firm. Use a different admin email."

function hashConsentToken(token: string): string {
	return createHash("sha256").update(token.trim()).digest("hex")
}

type TransferConsentRow = typeof enterpriseEnpTransferConsents.$inferSelect

function consentState(
	row: TransferConsentRow,
	now = new Date()
): EnterpriseEnpTransferConsentState {
	if (row.status === "accepted") return "used"
	if (row.status === "revoked") return "revoked"
	if (row.status === "expired" || row.expiresAt.getTime() <= now.getTime()) return "expired"
	return "pending"
}

@Injectable()
export class EnterprisesService {
	private readonly log = new Logger(EnterprisesService.name)

	constructor(
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		private readonly enpMembership: DoconchainInviteService,
		private readonly files: FilesService
	) {}

	async list(ctx: QlegalSessionContext): Promise<Enterprise[]> {
		const scope = this.scopeIds(ctx)
		if (scope && scope.length === 0) return []

		const rows = await db
			.select({
				id: subOrgs.id,
				parentId: subOrgs.parentId,
				path: subOrgs.path,
				name: subOrgs.name,
				address: subOrgs.address,
				enterpriseTag: subOrgs.enterpriseTag,
				status: subOrgs.status,
				ownerId: subOrgs.ownerId,
				createdAt: subOrgs.createdAt,
			})
			.from(subOrgs)
			.where(
				and(
					eq(subOrgs.kind, "firm"),
					isNull(subOrgs.deletedAt),
					scope ? inArray(subOrgs.id, scope) : undefined
				)
			)

		if (rows.length === 0) return []
		const ids = rows.map(row => row.id)
		const [admins, enpCounts, vaultIds] = await Promise.all([
			this.adminMap(ids),
			this.enpCountMap(ids),
			this.vaultLinkedIds(ids),
		])
		const childCount = new Map<string, number>()
		for (const row of rows) {
			if (!row.parentId) continue
			childCount.set(row.parentId, (childCount.get(row.parentId) ?? 0) + 1)
		}

		const poolNodes = rows.map(row => ({
			id: row.id,
			path: normalizeEnterprisePath(row.path, row.id),
			status: row.status,
		}))

		return rows
			.map(row => {
				const self = poolNodes.find(node => node.id === row.id)!
				const pool = pruneEnterprisePool(
					self,
					poolNodes.filter(node => node.path.startsWith(`${self.path}/`))
				)
				return {
					...this.toEnterprise(row, {
						admin: admins.get(row.id) ?? null,
						directEnpCount: enpCounts.get(row.id) ?? 0,
						childCount: childCount.get(row.id) ?? 0,
						vaultLinked: vaultIds.has(row.id),
					}),
					poolEnpCount:
						row.status === "active"
							? pool.reduce((sum, id) => sum + (enpCounts.get(id) ?? 0), 0)
							: 0,
				}
			})
			.sort((a, b) => a.path.localeCompare(b.path) || a.name.localeCompare(b.name))
	}

	async create(
		input: CreateEnterpriseInput,
		actorUserId: string,
		ctx: QlegalSessionContext
	): Promise<CreateEnterpriseResult> {
		const name = input.name.trim()
		const address = input.address.trim()
		const adminName = input.adminName.trim()
		const adminEmail = input.adminEmail.trim().toLowerCase()
		const parentId = input.parentId?.trim() || null
		if (!parentId && !this.isPlatform(ctx)) {
			throw new ForbiddenException("Only a platform admin can create a root enterprise")
		}

		const parent = parentId ? await this.requireEnterprise(parentId, ctx) : null
		if (parent && parent.status !== "active") {
			throw new BadRequestException("Sub-enterprises can only be added under an active enterprise")
		}
		if (parent && !fitsMaxDepth(normalizeEnterprisePath(parent.path, parent.id))) {
			throw new BadRequestException(MAX_DEPTH_MESSAGE)
		}

		const id = randomUUID()
		const { token, tokenHash } = newSubOrgAdminInviteToken()
		const now = new Date()
		const expiresAt = new Date(now.getTime() + SUB_ORG_ADMIN_INVITE_TTL_MS)

		let pendingInvite = true
		let adminUserId: string | null = null
		try {
			const provisioned = await db.transaction(async tx => {
				// MED3: same tree locks as relocate, then the path/depth from the locked parent row.
				const path = await this.lockParentForCreate(tx, id, parent?.id ?? null)
				const admin = await this.reserveAdmin(tx, {
					adminEmail,
					adminName,
					now,
					subOrgId: id,
					parentId: parent?.id ?? null,
				})
				pendingInvite = admin.pending
				adminUserId = admin.userId
				const ownerId = admin.userId ?? actorUserId
				const [created] = await tx
					.insert(subOrgs)
					.values({
						id,
						ownerId,
						name,
						kind: "firm",
						parentId,
						path,
						status: "active",
						address,
						enterpriseTag: input.tag,
						createdAt: now,
						updatedAt: now,
					})
					.returning({
						id: subOrgs.id,
						parentId: subOrgs.parentId,
						path: subOrgs.path,
						name: subOrgs.name,
						address: subOrgs.address,
						enterpriseTag: subOrgs.enterpriseTag,
						status: subOrgs.status,
						ownerId: subOrgs.ownerId,
						createdAt: subOrgs.createdAt,
					})
				if (!created) throw new Error("Failed to create enterprise")
				await tx.insert(subOrgAdminInvites).values({
					userId: admin.userId,
					subOrgId: created.id,
					email: adminEmail,
					adminName,
					tokenHash,
					expiresAt,
					acceptedAt: admin.pending ? null : now,
					createdAt: now,
					updatedAt: now,
				})
				return created
			})

			let logoSaved = !input.logo
			if (input.logo) {
				try {
					await this.attachLogo(provisioned.id, actorUserId, input.logo)
					logoSaved = true
				} catch (error) {
					this.log.warn(
						`Enterprise ${provisioned.id} was created without a logo: ${
							error instanceof Error ? error.message : "unknown"
						}`
					)
				}
			}

			if (pendingInvite) {
				await this.sendAdminInviteEmail({
					email: adminEmail,
					name: adminName,
					orgName: name,
					token,
				})
			}
			await this.audit(actorUserId, "enterprise_created", id, {
				parentId,
				tag: input.tag,
				inviteEmail: adminEmail,
				placeholderAdmin: pendingInvite,
				logoSaved,
			})
			return {
				...this.toEnterprise(provisioned, {
					admin: {
						adminUserId,
						adminName,
						adminEmail,
						adminInvitePending: pendingInvite,
					},
					directEnpCount: 0,
					childCount: 0,
					vaultLinked: false,
				}),
				inviteEmail: adminEmail,
				logoSaved,
			}
		} catch (error) {
			if (isUniqueViolation(error)) {
				throw new BadRequestException(
					"This admin email already has an enterprise invite. Use a different email."
				)
			}
			if (isCheckViolation(error)) {
				throw new BadRequestException(
					"This change would create a loop or exceed the enterprise depth limit"
				)
			}
			if (isLockConflict(error)) throw new ConflictException(TREE_CHANGED_MESSAGE)
			throw error
		}
	}

	/**
	 * MED3: lock the parent and its root (FOR NO KEY UPDATE) in id order as `relocate` does, then
	 * recompute the new node's path and depth from the locked parent row, so a concurrent move
	 * of the parent's subtree can't leave the new child with a stale path.
	 */
	private async lockParentForCreate(
		tx: DbTx,
		id: string,
		parentId: string | null
	): Promise<string> {
		if (!parentId) return enterprisePath(id, null)
		const [preview] = await tx
			.select({ id: subOrgs.id, path: subOrgs.path })
			.from(subOrgs)
			.where(eq(subOrgs.id, parentId))
			.limit(1)
		if (!preview) throw new NotFoundException("Parent enterprise not found")
		const lockIds = new Set<string>([
			parentId,
			rootIdFromPath(normalizeEnterprisePath(preview.path, preview.id)),
		])
		const locked = await tx
			.select({
				id: subOrgs.id,
				path: subOrgs.path,
				status: subOrgs.status,
				kind: subOrgs.kind,
				deletedAt: subOrgs.deletedAt,
			})
			.from(subOrgs)
			.where(inArray(subOrgs.id, [...lockIds].sort()))
			.orderBy(subOrgs.id)
			// FOR NO KEY UPDATE: still conflicts with relocate's FOR UPDATE and with any UPDATE of
			// these rows (so create and relocate stay serialized), but not with the FOR KEY SHARE an
			// FK check takes, so a client/ENP join (users row locked first, then an FK to this firm)
			// can't deadlock against a create (parent locked first, then the admin's users row).
			.for("no key update")
		const parent = locked.find(row => row.id === parentId)
		if (!parent || parent.deletedAt || parent.kind !== "firm") {
			throw new NotFoundException("Parent enterprise not found")
		}
		if (parent.status !== "active") {
			throw new BadRequestException("Sub-enterprises can only be added under an active enterprise")
		}
		const parentPath = normalizeEnterprisePath(parent.path, parent.id)
		// The parent moved to another root between the preview and the lock.
		if (!lockIds.has(rootIdFromPath(parentPath))) {
			throw new ConflictException(TREE_CHANGED_MESSAGE)
		}
		if (!fitsMaxDepth(parentPath)) throw new BadRequestException(MAX_DEPTH_MESSAGE)
		return enterprisePath(id, parentPath)
	}

	private async attachLogo(
		subOrgId: string,
		actorUserId: string,
		logo: NonNullable<CreateEnterpriseInput["logo"]>
	): Promise<void> {
		const bytes = Buffer.from(logo.contentBase64, "base64")
		if (bytes.length === 0 || bytes.length > ORG_LOGO_MAX_BYTES) {
			throw new BadRequestException("Logo must be a PNG, JPEG, WebP, or SVG file up to 2MB.")
		}
		const path = join(tmpdir(), `enterprise-logo-${randomUUID()}`)
		await writeFile(path, bytes)
		try {
			const uploaded = await this.files.uploadMultipart({
				subOrgId,
				userId: actorUserId,
				file: {
					path,
					size: bytes.length,
					mimetype: logo.mime,
					originalname: logo.fileName,
				} as Express.Multer.File,
				rawBucket: "qlegal-documents",
				rawPurpose: "org_logo",
				bodySubOrgId: subOrgId,
			})
			await db
				.update(subOrgs)
				.set({ logoFileObjectId: uploaded.fileObjectId, updatedAt: new Date() })
				.where(eq(subOrgs.id, subOrgId))
		} finally {
			await unlink(path).catch(() => undefined)
		}
	}

	async move(
		input: { id: string; parentId: string | null },
		actorUserId: string,
		ctx: QlegalSessionContext
	): Promise<{ ok: true }> {
		const node = await this.requireEnterprise(input.id, ctx)
		const nextParentId = input.parentId?.trim() || null
		if (!nextParentId && !this.isPlatform(ctx)) {
			throw new ForbiddenException("Only a platform admin can move an enterprise to the root")
		}
		if (nextParentId === node.id) {
			throw new BadRequestException("An enterprise cannot be its own parent")
		}
		const currentParentId = node.parentId
		if (nextParentId === currentParentId) return { ok: true }

		const nextParent = nextParentId ? await this.requireEnterprise(nextParentId, ctx) : null
		if (nextParent && nextParent.status !== "active") {
			throw new BadRequestException("Move the enterprise under an active enterprise")
		}
		await this.relocate({ nodeId: node.id, parentId: nextParentId })
		await this.audit(actorUserId, "enterprise_moved", node.id, {
			fromParentId: currentParentId,
			toParentId: nextParentId,
		})
		return { ok: true }
	}

	/**
	 * Re-parents an enterprise (and its subtree) in one transaction (F5). Locks the node, the new
	 * parent and both roots in a fixed id order, then re-checks cycle, depth and status on the
	 * locked rows, so two concurrent cross-moves can't both pass. The DB trigger
	 * `sub_orgs_prevent_cycle` is the backstop.
	 */
	async relocate(
		input: { nodeId: string; parentId: string | null },
		hooks?: {
			inTx?: (tx: DbTx) => Promise<void>
			/** Link invites: the node must still be a root when the lock is taken. */
			requireRoot?: boolean
		}
	): Promise<{ fromParentId: string | null; oldPath: string; newPath: string }> {
		const preview = await db
			.select({ id: subOrgs.id, path: subOrgs.path })
			.from(subOrgs)
			.where(inArray(subOrgs.id, [input.nodeId, ...(input.parentId ? [input.parentId] : [])]))
		const lockIds = new Set<string>([input.nodeId])
		if (input.parentId) lockIds.add(input.parentId)
		for (const row of preview)
			lockIds.add(rootIdFromPath(normalizeEnterprisePath(row.path, row.id)))

		try {
			return await db.transaction(async tx => {
				const locked = await tx
					.select({
						id: subOrgs.id,
						parentId: subOrgs.parentId,
						path: subOrgs.path,
						status: subOrgs.status,
						kind: subOrgs.kind,
						deletedAt: subOrgs.deletedAt,
					})
					.from(subOrgs)
					.where(inArray(subOrgs.id, [...lockIds].sort()))
					.orderBy(subOrgs.id)
					.for("update")
				const node = locked.find(row => row.id === input.nodeId)
				if (!node || node.deletedAt || node.kind !== "firm") {
					throw new NotFoundException("Enterprise not found")
				}
				if (hooks?.requireRoot && node.parentId) {
					throw new BadRequestException(
						"This enterprise is already under a parent. Only a root enterprise can be linked."
					)
				}
				const parent = input.parentId ? locked.find(row => row.id === input.parentId) : null
				if (input.parentId && (!parent || parent.deletedAt || parent.kind !== "firm")) {
					throw new NotFoundException("Parent enterprise not found")
				}
				if (parent && parent.status !== "active") {
					throw new BadRequestException("Move the enterprise under an active enterprise")
				}
				const oldPath = normalizeEnterprisePath(node.path, node.id)
				const parentPath = parent ? normalizeEnterprisePath(parent.path, parent.id) : null
				// A root changed between the preview and the lock: the locked set is incomplete.
				const lockedRoots = [oldPath, parentPath].filter((p): p is string => Boolean(p))
				if (lockedRoots.some(p => !lockIds.has(rootIdFromPath(p)))) {
					throw new BadRequestException("The enterprise tree changed. Try again.")
				}
				if (parentPath && isSameOrDescendantPath(oldPath, parentPath)) {
					throw new BadRequestException(
						"An enterprise cannot be moved under itself or one of its sub-enterprises"
					)
				}
				const descendants = await tx
					.select({ path: subOrgs.path })
					.from(subOrgs)
					.where(and(sql`${subOrgs.path} like ${`${oldPath}/%`}`, isNull(subOrgs.deletedAt)))
				const extra = subtreeExtraLevels(
					oldPath,
					descendants.map(row => row.path ?? "").filter(Boolean)
				)
				if (!fitsMaxDepth(parentPath, extra)) {
					throw new BadRequestException(MAX_DEPTH_MESSAGE)
				}

				const newPath = enterprisePath(node.id, parentPath)
				const now = new Date()
				await tx
					.update(subOrgs)
					.set({ parentId: input.parentId, updatedAt: now })
					.where(eq(subOrgs.id, node.id))
				await tx
					.update(subOrgs)
					.set({
						// The ::int cast matters: an untyped param picks the regex form of substring() and nulls the path.
						path: sql`${newPath} || substring(${subOrgs.path} from ${oldPath.length + 1}::int)`,
						updatedAt: now,
					})
					.where(or(eq(subOrgs.path, oldPath), sql`${subOrgs.path} like ${`${oldPath}/%`}`))
				await hooks?.inTx?.(tx)
				return { fromParentId: node.parentId, oldPath, newPath }
			})
		} catch (error) {
			if (isCheckViolation(error)) {
				throw new BadRequestException(
					"This change would create a loop or exceed the enterprise depth limit"
				)
			}
			if (isLockConflict(error)) throw new ConflictException(TREE_CHANGED_MESSAGE)
			throw error
		}
	}

	async setStatus(
		input: { id: string; status: EnterpriseStatusValue },
		actorUserId: string,
		ctx: QlegalSessionContext
	): Promise<{ ok: true; removed?: boolean }> {
		const node = await this.requireEnterprise(input.id, ctx)
		const now = new Date()
		if (input.status === "archived") {
			const [child] = await db
				.select({ id: subOrgs.id })
				.from(subOrgs)
				.where(and(eq(subOrgs.parentId, node.id), isNull(subOrgs.deletedAt)))
				.limit(1)
			const enpCount = (await this.enpCountMap([node.id])).get(node.id) ?? 0
			const removed = !child && enpCount === 0
			await db
				.update(subOrgs)
				.set({
					status: "archived",
					deletedAt: removed ? now : null,
					updatedAt: now,
				})
				.where(eq(subOrgs.id, node.id))
			await this.audit(
				actorUserId,
				removed ? "enterprise_removed" : "enterprise_archived",
				node.id,
				{
					removed,
				}
			)
			return { ok: true, removed }
		}

		await db
			.update(subOrgs)
			.set({ status: input.status, updatedAt: now })
			.where(eq(subOrgs.id, node.id))
		await this.audit(actorUserId, "enterprise_status_changed", node.id, { status: input.status })
		return { ok: true }
	}

	async resendAdminInvite(
		enterpriseId: string,
		actorUserId: string,
		ctx: QlegalSessionContext
	): Promise<{ ok: true; inviteEmail: string }> {
		const node = await this.requireEnterprise(enterpriseId, ctx)
		const [invite] = await db
			.select()
			.from(subOrgAdminInvites)
			.where(eq(subOrgAdminInvites.subOrgId, node.id))
			.orderBy(desc(subOrgAdminInvites.createdAt))
			.limit(1)
		if (!invite) throw new NotFoundException("No enterprise admin invite exists")
		if (invite.acceptedAt) {
			throw new BadRequestException("This admin has already accepted the invite")
		}
		if (invite.userId) {
			const [credential] = await db
				.select({ userId: accounts.userId })
				.from(accounts)
				.where(and(eq(accounts.userId, invite.userId), eq(accounts.providerId, "credential")))
				.limit(1)
			if (credential) {
				throw new BadRequestException("This admin has already accepted the invite")
			}
		}

		const { token, tokenHash } = newSubOrgAdminInviteToken()
		const now = new Date()
		await db
			.update(subOrgAdminInvites)
			.set({
				tokenHash,
				expiresAt: new Date(now.getTime() + SUB_ORG_ADMIN_INVITE_TTL_MS),
				updatedAt: now,
			})
			.where(eq(subOrgAdminInvites.id, invite.id))
		await this.sendAdminInviteEmail({
			email: invite.email,
			name: invite.adminName?.trim() || invite.email,
			orgName: node.name,
			token,
		})
		await this.audit(actorUserId, "enterprise_admin_invite_resent", node.id, {
			email: invite.email,
		})
		return { ok: true, inviteEmail: invite.email }
	}

	async listMembers(enterpriseId: string, ctx: QlegalSessionContext): Promise<EnterpriseMember[]> {
		const node = await this.requireEnterprise(enterpriseId, ctx)
		const rows = await db
			.select({
				userId: users.id,
				email: users.email,
				userName: users.name,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(enpProfiles.userId, users.id))
			.where(and(enpInFirm(node.id), isNull(users.deletedAt)))
		return rows
			.map(row => {
				const name = `${row.firstName} ${row.lastName}`.trim() || row.userName.trim()
				return { userId: row.userId, email: row.email, name: name || row.email }
			})
			.sort((a, b) => a.name.localeCompare(b.name))
	}

	/**
	 * F3 (Q12 A). Independent ENPs and ENPs already in the actor's tree are assigned now. An ENP
	 * in another enterprise needs their consent when the actor is an enterprise admin (we email
	 * the target's `/join/enterprise/{token}` link), or an explicit confirm from a platform admin.
	 */
	async transferMember(
		input: {
			id: string
			email: string
			confirmMoveFromOtherEnterprise?: boolean
			sendConsentInvite?: boolean
		},
		actorUserId: string,
		ctx: QlegalSessionContext
	): Promise<{
		ok: true
		outcome: "assigned" | "consent_required" | "consent_sent" | "confirm_required"
		currentEnterpriseName: string | null
	}> {
		const node = await this.requireActiveEnterprise(input.id, ctx)
		const email = input.email.trim().toLowerCase()
		const [enpUser] = await db
			.select({ id: users.id, name: users.name, platformRole: users.platformRole })
			.from(users)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(and(sql`lower(${users.email}) = ${email}`, isNull(users.deletedAt)))
			.limit(1)
		if (!enpUser) {
			throw new NotFoundException("No electronic notary account uses this email")
		}
		// T-014 H1: staff accounts are never assigned as an enterprise's ENP.
		if (enpUser.platformRole && enpUser.platformRole !== "none") {
			throw new ForbiddenException(STAFF_NOT_ENP_MESSAGE)
		}
		const currentFirmId = await firmSubOrgIdForEnpUser(enpUser.id)
		const current =
			currentFirmId && currentFirmId !== node.id ? await this.firmSummary(currentFirmId) : null
		const foreign = Boolean(current) && !this.inActorTree(current!.id, ctx)

		if (foreign && current) {
			if (this.isPlatform(ctx)) {
				if (!input.confirmMoveFromOtherEnterprise) {
					return { ok: true, outcome: "confirm_required", currentEnterpriseName: current.name }
				}
			} else {
				if (!input.sendConsentInvite) {
					return { ok: true, outcome: "consent_required", currentEnterpriseName: current.name }
				}
				// One-time consent bound to this ENP; the standing join link is never emailed here.
				const consent = await this.createTransferConsent({
					targetId: node.id,
					enpUserId: enpUser.id,
					email,
					fromFirmId: current.id,
					actorUserId,
				})
				try {
					await this.email.sendTransactional(email, "enterprise_enp_transfer_consent", {
						name: enpUser.name?.trim() || email,
						orgName: node.name,
						currentName: current.name,
						inviteUrl: consent.inviteUrl,
					})
				} catch (error) {
					this.log.warn(
						`Failed to send ENP consent invite: ${error instanceof Error ? error.message : String(error)}`
					)
				}
				await this.audit(actorUserId, "enterprise_enp_consent_sent", node.id, {
					email,
					fromFirmId: current.id,
					consentId: consent.id,
					revokedConsentIds: consent.revokedIds,
				})
				return { ok: true, outcome: "consent_sent", currentEnterpriseName: current.name }
			}
		}

		const attached = await this.enpMembership.attachExistingEnpByEmail(email, node.id)
		if (!attached) {
			throw new NotFoundException("No electronic notary account uses this email")
		}
		await this.audit(actorUserId, "enterprise_member_transferred", node.id, {
			email,
			fromFirmId: current?.id ?? null,
			confirmedForeign: foreign,
		})
		if (current) {
			await this.notifyEnpMoved(current, { enpName: enpUser.name, targetName: node.name })
		}
		return { ok: true, outcome: "assigned", currentEnterpriseName: current?.name ?? null }
	}

	async removeMember(
		input: { id: string; email: string },
		actorUserId: string,
		ctx: QlegalSessionContext
	): Promise<{ ok: true }> {
		const node = await this.requireEnterprise(input.id, ctx)
		const email = input.email.trim().toLowerCase()
		const removed = await this.enpMembership.detachExistingEnpByEmail(email, node.id)
		if (!removed) {
			throw new NotFoundException("This electronic notary is not assigned to the enterprise")
		}
		await this.audit(actorUserId, "enterprise_member_removed", node.id, { email })
		return { ok: true }
	}

	async ensureEnpInvite(
		enterpriseId: string,
		actorUserId: string,
		ctx: QlegalSessionContext
	): Promise<EnterpriseEnpInvite> {
		const node = await this.requireActiveEnterprise(enterpriseId, ctx)
		const [existing] = await db
			.select()
			.from(enterpriseEnpInvites)
			.where(
				and(eq(enterpriseEnpInvites.subOrgId, node.id), isNull(enterpriseEnpInvites.revokedAt))
			)
			.limit(1)
		if (existing) {
			return {
				enterpriseId: node.id,
				name: node.name,
				token: existing.token,
				inviteUrl: this.enpInviteUrl(existing.token),
			}
		}
		const token = randomBytes(24).toString("base64url")
		const now = new Date()
		const [created] = await db
			.insert(enterpriseEnpInvites)
			.values({
				subOrgId: node.id,
				token,
				createdByUserId: actorUserId,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!created) throw new Error("Failed to create ENP invite")
		await this.audit(actorUserId, "enterprise_enp_invite_created", node.id, {})
		return {
			enterpriseId: node.id,
			name: node.name,
			token: created.token,
			inviteUrl: this.enpInviteUrl(created.token),
		}
	}

	async resolveEnpInvite(
		token: string,
		viewerUserId?: string | null
	): Promise<{
		name: string
		status: EnterpriseStatusValue
		currentEnterpriseName: string | null
		consent?: {
			state: EnterpriseEnpTransferConsentState
			forThisAccount: boolean | null
			inviteEmail: string | null
			expiresAt: string
		} | null
	}> {
		const consent = await this.findTransferConsent(token)
		if (consent) {
			const target = await this.firmSummaryAny(consent.subOrgId)
			if (!target) throw new NotFoundException("Invite link not found")
			let currentEnterpriseName: string | null = null
			if (viewerUserId) {
				const currentFirmId = await firmSubOrgIdForEnpUser(viewerUserId)
				if (currentFirmId && currentFirmId !== target.id) {
					currentEnterpriseName = (await this.firmSummary(currentFirmId))?.name ?? null
				}
			}
			return {
				name: target.name,
				status: target.status,
				currentEnterpriseName,
				consent: {
					state: consentState(consent),
					forThisAccount: viewerUserId ? viewerUserId === consent.enpUserId : null,
					// LOW: the ENP's email only to that ENP, never to another holder of the link.
					inviteEmail: viewerUserId === consent.enpUserId ? consent.inviteeEmail : null,
					expiresAt: consent.expiresAt.toISOString(),
				},
			}
		}
		const row = await this.inviteEnterprise(token)
		// F3 consent copy: only a signed-in ENP sees their own current enterprise.
		let currentEnterpriseName: string | null = null
		if (viewerUserId) {
			const currentFirmId = await firmSubOrgIdForEnpUser(viewerUserId)
			if (currentFirmId && currentFirmId !== row.id) {
				currentEnterpriseName = (await this.firmSummary(currentFirmId))?.name ?? null
			}
		}
		return { name: row.name, status: row.status, currentEnterpriseName }
	}

	async claimEnpInvite(
		token: string,
		userId: string
	): Promise<{ ok: true; enterpriseName: string }> {
		const consent = await this.findTransferConsent(token)
		if (consent) return this.claimTransferConsent(consent, userId)
		const row = await this.inviteEnterprise(token)
		if (row.status !== "active" || row.deletedAt) {
			throw new BadRequestException("This enterprise is not accepting notaries")
		}
		const [user] = await db
			.select({ email: users.email, name: users.name, platformRole: users.platformRole })
			.from(users)
			.where(and(eq(users.id, userId), isNull(users.deletedAt)))
			.limit(1)
		if (!user) throw new ForbiddenException("Authentication required")
		if (user.platformRole && user.platformRole !== "none") {
			throw new ForbiddenException(ENP_JOIN_ONLY_MESSAGE)
		}
		const [enp] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (!enp) {
			throw new ForbiddenException("Only an electronic notary can join an enterprise")
		}
		const previousFirmId = await firmSubOrgIdForEnpUser(userId)
		const previous =
			previousFirmId && previousFirmId !== row.id ? await this.firmSummary(previousFirmId) : null
		const attached = await this.enpMembership.attachExistingEnpByEmail(user.email, row.id)
		if (!attached) {
			throw new BadRequestException("Your notary account could not be assigned to this enterprise")
		}
		await this.audit(userId, "enterprise_enp_invite_claimed", row.id, {
			email: user.email,
			fromFirmId: previous?.id ?? null,
		})
		if (previous) {
			await this.notifyEnpMoved(previous, { enpName: user.name, targetName: row.name })
		}
		return { ok: true, enterpriseName: row.name }
	}

	/**
	 * F3 one-time consent: revoke this ENP's older pending consents (any enterprise), then issue a
	 * fresh 7-day token. Only the hash is stored.
	 */
	private async createTransferConsent(input: {
		targetId: string
		enpUserId: string
		email: string
		fromFirmId: string
		actorUserId: string
	}): Promise<{ id: string; inviteUrl: string; revokedIds: string[] }> {
		const token = randomBytes(24).toString("base64url")
		const now = new Date()
		const created = await db
			.transaction(async tx => {
				// Only this target's older pending consent for the ENP; other enterprises' requests stay.
				const revoked = await tx
					.update(enterpriseEnpTransferConsents)
					.set({ status: "revoked", decidedAt: now, updatedAt: now })
					.where(
						and(
							eq(enterpriseEnpTransferConsents.enpUserId, input.enpUserId),
							eq(enterpriseEnpTransferConsents.subOrgId, input.targetId),
							eq(enterpriseEnpTransferConsents.status, "pending")
						)
					)
					.returning({ id: enterpriseEnpTransferConsents.id })
				const [created] = await tx
					.insert(enterpriseEnpTransferConsents)
					.values({
						subOrgId: input.targetId,
						enpUserId: input.enpUserId,
						inviteeEmail: input.email,
						fromSubOrgId: input.fromFirmId,
						tokenHash: hashConsentToken(token),
						status: "pending",
						expiresAt: new Date(now.getTime() + ENTERPRISE_ENP_TRANSFER_CONSENT_TTL_MS),
						requestedByUserId: input.actorUserId,
						createdAt: now,
						updatedAt: now,
					})
					.returning({ id: enterpriseEnpTransferConsents.id })
				if (!created) throw new Error("Failed to create ENP transfer consent")
				return {
					id: created.id,
					inviteUrl: this.enpInviteUrl(token),
					revokedIds: revoked.map(row => row.id),
				}
			})
			.catch((error: unknown) => {
				// Two transfers for the same ENP + enterprise raced the pending unique index.
				if (isUniqueViolation(error)) {
					throw new ConflictException("A consent request for this ENP was just sent. Try again.")
				}
				throw error
			})
		return created
	}

	private async findTransferConsent(token: string): Promise<TransferConsentRow | null> {
		const trimmed = token.trim()
		if (!trimmed) return null
		const [row] = await db
			.select()
			.from(enterpriseEnpTransferConsents)
			.where(eq(enterpriseEnpTransferConsents.tokenHash, hashConsentToken(trimmed)))
			.limit(1)
		return row ?? null
	}

	/**
	 * Claim a one-time consent: only the bound ENP (user id and email), only while pending and
	 * unexpired, and only once (the row is consumed atomically before the move).
	 */
	private async claimTransferConsent(
		consent: TransferConsentRow,
		userId: string
	): Promise<{ ok: true; enterpriseName: string }> {
		const state = consentState(consent)
		if (state === "expired") throw new BadRequestException(ENP_CONSENT_EXPIRED_MESSAGE)
		if (state !== "pending") throw new NotFoundException(ENP_CONSENT_USED_MESSAGE)
		const [user] = await db
			.select({ email: users.email, name: users.name, platformRole: users.platformRole })
			.from(users)
			.where(and(eq(users.id, userId), isNull(users.deletedAt)))
			.limit(1)
		if (!user) throw new ForbiddenException("Authentication required")
		if (
			consent.enpUserId !== userId ||
			user.email.trim().toLowerCase() !== consent.inviteeEmail.trim().toLowerCase()
		) {
			throw new ForbiddenException(ENP_CONSENT_WRONG_ACCOUNT_MESSAGE)
		}
		// T-014 H1: checked before the consent is consumed, so a refused claim leaves it pending.
		if (user.platformRole && user.platformRole !== "none") {
			throw new ForbiddenException(ENP_JOIN_ONLY_MESSAGE)
		}
		const target = await this.firmSummaryAny(consent.subOrgId)
		if (!target || target.status !== "active") {
			throw new BadRequestException("This enterprise is not accepting notaries")
		}
		const now = new Date()
		const [consumed] = await db
			.update(enterpriseEnpTransferConsents)
			.set({ status: "accepted", decidedAt: now, updatedAt: now })
			.where(
				and(
					eq(enterpriseEnpTransferConsents.id, consent.id),
					eq(enterpriseEnpTransferConsents.status, "pending"),
					gt(enterpriseEnpTransferConsents.expiresAt, now)
				)
			)
			.returning({ id: enterpriseEnpTransferConsents.id })
		if (!consumed) throw new NotFoundException(ENP_CONSENT_USED_MESSAGE)

		const previousFirmId = await firmSubOrgIdForEnpUser(userId)
		const previous =
			previousFirmId && previousFirmId !== target.id ? await this.firmSummary(previousFirmId) : null
		// Nothing moved (false or a throw): give the consent back so the ENP can retry, unless a newer
		// pending consent for the same ENP + enterprise was sent meanwhile; then this one is revoked.
		const restoreConsent = async () => {
			const now = new Date()
			const ownRow = and(
				eq(enterpriseEnpTransferConsents.id, consent.id),
				eq(enterpriseEnpTransferConsents.status, "accepted")
			)
			const restored = await db
				.update(enterpriseEnpTransferConsents)
				.set({ status: "pending", decidedAt: null, updatedAt: now })
				.where(
					and(
						ownRow,
						sql`not exists (
							select 1 from ${enterpriseEnpTransferConsents} newer
							where newer.enp_user_id = ${consent.enpUserId}
								and newer.sub_org_id = ${consent.subOrgId}
								and newer.status = 'pending'
								and newer.id <> ${consent.id}
						)`
					)
				)
				.returning({ id: enterpriseEnpTransferConsents.id })
				.catch((error: unknown) => {
					if (isUniqueViolation(error)) return []
					throw error
				})
			if (restored.length === 0) {
				await db
					.update(enterpriseEnpTransferConsents)
					.set({ status: "revoked", decidedAt: now, updatedAt: now })
					.where(ownRow)
			}
		}
		let attached: boolean
		try {
			attached = await this.enpMembership.attachExistingEnpByEmail(user.email, target.id)
		} catch (error) {
			await restoreConsent()
			throw error
		}
		if (!attached) {
			await restoreConsent()
			throw new BadRequestException("Your notary account could not be assigned to this enterprise")
		}
		await this.audit(userId, "enterprise_enp_invite_claimed", target.id, {
			email: user.email,
			fromFirmId: previous?.id ?? null,
			via: "transfer_consent",
			consentId: consent.id,
		})
		if (previous) {
			await this.notifyEnpMoved(previous, { enpName: user.name, targetName: target.name })
		}
		return { ok: true, enterpriseName: target.name }
	}

	/** A firm enterprise row with its status (not limited to active), or null. */
	private async firmSummaryAny(
		firmId: string
	): Promise<{ id: string; name: string; status: EnterpriseStatusValue } | null> {
		const [row] = await db
			.select({ id: subOrgs.id, name: subOrgs.name, status: subOrgs.status })
			.from(subOrgs)
			.where(and(eq(subOrgs.id, firmId), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
			.limit(1)
		return row ? { ...row, status: row.status as EnterpriseStatusValue } : null
	}

	private async inviteEnterprise(
		token: string
	): Promise<EnterpriseRow & { deletedAt: Date | null }> {
		const trimmed = token.trim()
		if (!trimmed) throw new NotFoundException("Invite link not found")
		const [row] = await db
			.select({
				id: subOrgs.id,
				parentId: subOrgs.parentId,
				path: subOrgs.path,
				name: subOrgs.name,
				address: subOrgs.address,
				enterpriseTag: subOrgs.enterpriseTag,
				status: subOrgs.status,
				ownerId: subOrgs.ownerId,
				createdAt: subOrgs.createdAt,
				deletedAt: subOrgs.deletedAt,
			})
			.from(enterpriseEnpInvites)
			.innerJoin(subOrgs, eq(enterpriseEnpInvites.subOrgId, subOrgs.id))
			.where(and(eq(enterpriseEnpInvites.token, trimmed), isNull(enterpriseEnpInvites.revokedAt)))
			.limit(1)
		if (!row || row.deletedAt) throw new NotFoundException("Invite link not found")
		return row
	}

	async requireEnterprise(id: string, ctx: QlegalSessionContext): Promise<EnterpriseRow> {
		const [row] = await db
			.select({
				id: subOrgs.id,
				parentId: subOrgs.parentId,
				path: subOrgs.path,
				name: subOrgs.name,
				address: subOrgs.address,
				enterpriseTag: subOrgs.enterpriseTag,
				status: subOrgs.status,
				ownerId: subOrgs.ownerId,
				createdAt: subOrgs.createdAt,
			})
			.from(subOrgs)
			.where(and(eq(subOrgs.id, id.trim()), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
			.limit(1)
		if (!row) throw new NotFoundException("Enterprise not found")
		const scope = this.scopeIds(ctx)
		if (scope && !scope.includes(row.id)) {
			throw new ForbiddenException("You cannot manage this enterprise")
		}
		return row
	}

	async requireActiveEnterprise(id: string, ctx: QlegalSessionContext): Promise<EnterpriseRow> {
		const row = await this.requireEnterprise(id, ctx)
		if (row.status !== "active") {
			throw new BadRequestException("This enterprise is not active")
		}
		return row
	}

	private async reserveAdmin(
		tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
		input: {
			adminEmail: string
			adminName: string
			now: Date
			subOrgId: string
			parentId: string | null
		}
	): Promise<{ userId: string | null; pending: boolean }> {
		// L-a: lock the account row; client/ENP joins lock it too, so a join can't slip in between
		// the membership check and the promotion.
		const [existingUser] = await tx
			.select({ id: users.id, platformRole: users.platformRole, deletedAt: users.deletedAt })
			.from(users)
			.where(sql`lower(${users.email}) = ${input.adminEmail}`)
			.limit(1)
			.for("update")

		const [pendingInvite] = await tx
			.select({ id: subOrgAdminInvites.id })
			.from(subOrgAdminInvites)
			.where(
				and(
					sql`lower(${subOrgAdminInvites.email}) = ${input.adminEmail}`,
					isNull(subOrgAdminInvites.acceptedAt)
				)
			)
			.limit(1)
		if (pendingInvite) {
			throw new BadRequestException(
				"This admin email already has a pending invite. Use a different email."
			)
		}

		if (existingUser?.deletedAt) {
			await tx
				.update(users)
				.set({
					email: `freed.${existingUser.id}.${input.now.getTime()}@invalid.local`,
					updatedAt: input.now,
				})
				.where(eq(users.id, existingUser.id))
			return { userId: null, pending: true }
		}
		if (!existingUser) {
			return { userId: null, pending: true }
		}
		if (existingUser.platformRole !== "none") {
			throw new BadRequestException(
				"This person already has a platform role. Use a different admin email. A parent admin can manage sub-enterprises without being their admin."
			)
		}
		const [existingInvite] = await tx
			.select({ id: subOrgAdminInvites.id })
			.from(subOrgAdminInvites)
			.where(eq(subOrgAdminInvites.userId, existingUser.id))
			.limit(1)
		if (existingInvite) {
			throw new BadRequestException(
				"This person already administers an enterprise. Use a different email."
			)
		}
		const [credential] = await tx
			.select({ userId: accounts.userId })
			.from(accounts)
			.where(and(eq(accounts.userId, existingUser.id), eq(accounts.providerId, "credential")))
			.limit(1)
		if (!credential) {
			throw new BadRequestException("This email is reserved. Choose a different admin email.")
		}
		// T-014 H1 (minimal F4): staff never keep a client/ENP membership in a firm outside the
		// tree they will administer. L-b: the new org's ancestors (its parent's chain) are allowed.
		const foreign = await findForeignFirmMembership(tx, {
			userId: existingUser.id,
			treeRootIds: [input.subOrgId],
			ancestorsOfIds: input.parentId ? [input.parentId] : [],
		})
		if (foreign) {
			throw new BadRequestException(STAFF_FOREIGN_FIRM_MESSAGE)
		}

		await tx
			.update(users)
			.set({
				name: input.adminName,
				platformRole: "sub_org_admin",
				emailVerified: true,
				updatedAt: input.now,
			})
			.where(eq(users.id, existingUser.id))
		return { userId: existingUser.id, pending: false }
	}

	private async adminMap(ids: string[]) {
		const invites = await db
			.select({
				subOrgId: subOrgAdminInvites.subOrgId,
				userId: subOrgAdminInvites.userId,
				email: subOrgAdminInvites.email,
				adminName: subOrgAdminInvites.adminName,
				acceptedAt: subOrgAdminInvites.acceptedAt,
				createdAt: subOrgAdminInvites.createdAt,
			})
			.from(subOrgAdminInvites)
			.where(inArray(subOrgAdminInvites.subOrgId, ids))
			.orderBy(desc(subOrgAdminInvites.createdAt))
		const map = new Map<
			string,
			{
				adminUserId: string | null
				adminName: string | null
				adminEmail: string | null
				adminInvitePending: boolean
			}
		>()
		for (const invite of invites) {
			if (map.has(invite.subOrgId)) continue
			map.set(invite.subOrgId, {
				adminUserId: invite.userId,
				adminName: invite.adminName,
				adminEmail: invite.email,
				adminInvitePending: !invite.acceptedAt,
			})
		}
		return map
	}

	private async enpCountMap(ids: string[]) {
		if (ids.length === 0) return new Map<string, number>()
		const firmKey = sql<string>`coalesce(${enpProfiles.firmSubOrgId}, ${enpProfiles.subOrgId})`
		const rows = await db
			.select({ subOrgId: firmKey, n: sql<number>`count(*)::int` })
			.from(enpProfiles)
			.innerJoin(users, eq(enpProfiles.userId, users.id))
			.where(and(enpInAnyFirm(ids), isNull(users.deletedAt)))
			.groupBy(firmKey)
		return new Map(rows.filter(row => row.subOrgId).map(row => [row.subOrgId, Number(row.n)]))
	}

	private async vaultLinkedIds(ids: string[]) {
		const rows = await db
			.select({ id: doconchainSubOrgInvites.qlegalSubOrgId })
			.from(doconchainSubOrgInvites)
			.where(
				and(
					inArray(doconchainSubOrgInvites.qlegalSubOrgId, ids),
					isNull(doconchainSubOrgInvites.revokedAt)
				)
			)
		return new Set(rows.map(row => row.id).filter((id): id is string => Boolean(id)))
	}

	private toEnterprise(
		row: EnterpriseRow,
		extra: {
			admin: {
				adminUserId: string | null
				adminName: string | null
				adminEmail: string | null
				adminInvitePending: boolean
			} | null
			directEnpCount: number
			childCount: number
			vaultLinked: boolean
		}
	): Enterprise {
		const path = normalizeEnterprisePath(row.path, row.id)
		return {
			id: row.id,
			parentId: row.parentId,
			path,
			depth: depthFromPath(path),
			name: row.name,
			address: row.address,
			tag: row.enterpriseTag,
			status: row.status,
			adminUserId: extra.admin?.adminUserId ?? null,
			adminName: extra.admin?.adminName ?? null,
			adminEmail: extra.admin?.adminEmail ?? null,
			adminInvitePending: extra.admin?.adminInvitePending ?? false,
			directEnpCount: extra.directEnpCount,
			childCount: extra.childCount,
			vaultLinked: extra.vaultLinked,
			createdAt: row.createdAt.toISOString(),
		}
	}

	private inActorTree(firmId: string, ctx: QlegalSessionContext): boolean {
		if (this.isPlatform(ctx)) return false
		return (this.scopeIds(ctx) ?? []).includes(firmId)
	}

	private async firmSummary(
		firmId: string
	): Promise<{ id: string; name: string; ownerId: string } | null> {
		const [row] = await db
			.select({ id: subOrgs.id, name: subOrgs.name, ownerId: subOrgs.ownerId })
			.from(subOrgs)
			.where(and(eq(subOrgs.id, firmId), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
			.limit(1)
		return row ?? null
	}

	/**
	 * Q14(d): tell the losing enterprise's owner when an ENP moves away. There is no in-app
	 * notification store yet, so this is an email; the audit row carries `fromFirmId`.
	 */
	private async notifyEnpMoved(
		from: { id: string; name: string; ownerId: string },
		input: { enpName: string | null; targetName: string }
	): Promise<void> {
		try {
			const [owner] = await db
				.select({ email: users.email })
				.from(users)
				.where(and(eq(users.id, from.ownerId), isNull(users.deletedAt)))
				.limit(1)
			if (!owner) return
			await this.email.sendTransactional(owner.email, "enterprise_enp_moved", {
				enpName: input.enpName?.trim() || "A notary",
				targetName: input.targetName,
				orgName: from.name,
			})
		} catch (error) {
			this.log.warn(
				`Failed to send ENP moved notice: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	/** Non-platform callers: owned enterprises + descendants only (T-014 H1). */
	scopeIds(ctx: QlegalSessionContext): string[] | null {
		if (this.isPlatform(ctx)) return null
		return enterpriseAdminSubOrgIds(ctx) ?? []
	}

	isPlatform(ctx: QlegalSessionContext): boolean {
		return PLATFORM_ROLES.has(ctx.role)
	}

	private enpInviteUrl(token: string): string {
		return `${publicAppUrl()}/join/enterprise/${token}`
	}

	private async sendAdminInviteEmail(input: {
		email: string
		name: string
		orgName: string
		token: string
	}): Promise<void> {
		const registerUrl = `${publicAppUrl()}/register?email=${encodeURIComponent(input.email)}`
		const inviteUrl = `${publicAppUrl()}/join/sub-org-admin/${input.token}`
		try {
			await this.email.sendTransactional(input.email, "sub_org_admin_invite", {
				name: input.name,
				orgName: input.orgName,
				inviteUrl,
				registerUrl,
				email: input.email,
			})
		} catch (error) {
			this.log.warn(
				`Failed to send enterprise admin invite to ${input.email}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}
	}

	async audit(
		actorUserId: string,
		eventType: string,
		enterpriseId: string,
		payload: Record<string, unknown>
	): Promise<void> {
		await db.insert(auditEvents).values({
			actorUserId,
			subOrgId: enterpriseId,
			eventType,
			targetTable: "sub_orgs",
			targetId: enterpriseId,
			payload,
		})
	}
}

function isCheckViolation(error: unknown): boolean {
	return hasPgCode(error, "23514")
}

/** deadlock_detected / serialization_failure: two tree changes crossed; the caller can retry. */
function isLockConflict(error: unknown): boolean {
	return hasPgCode(error, "40P01") || hasPgCode(error, "40001")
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

function isUniqueViolation(error: unknown): boolean {
	const seen = new Set<unknown>()
	let current: unknown = error
	while (current && typeof current === "object" && !seen.has(current)) {
		seen.add(current)
		if ("code" in current && (current as { code?: string }).code === "23505") return true
		current = "cause" in current ? (current as { cause?: unknown }).cause : undefined
	}
	return false
}
