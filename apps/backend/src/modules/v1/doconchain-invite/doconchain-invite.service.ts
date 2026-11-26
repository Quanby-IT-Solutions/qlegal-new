import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common"
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm"

import {
	clientProfiles,
	doconchainSubOrgInviteClaims,
	doconchainSubOrgInvites,
	enpProfiles,
	sessions,
	subOrgs,
	users,
} from "@repo/db/schema"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { enpInFirm } from "@/modules/v1/sub-orgs/lib/firm-scope"

import { decideAttachEnpToFirm } from "./lib/attach-enp-to-firm"
import { decideDetachEnpFromFirm } from "./lib/detach-enp-from-firm"
import {
	decideOrgInviteEligibility,
	messageForOrgInviteEligibility,
} from "./lib/org-invite-eligibility"

export type PendingFirmInviteClaim = {
	claimId: string
	inviteId: string
	qlegalSubOrgId: string
	subOrganizationName: string
}

@Injectable()
export class DoconchainInviteService {
	private readonly log = new Logger(DoconchainInviteService.name)

	constructor(private readonly dc: DoconchainAdapterService) {}

	async resolve(token: string) {
		const row = await this.findActiveInvite(token)
		let photoUrl: string | null = null
		try {
			const orgs = await this.dc.fetchSubOrganizations()
			const match = orgs.find(
				o => o.uuid === row.subOrganizationUuid || o.id === row.doconchainOrganizationId
			)
			photoUrl = match?.photoUrl?.trim() || null
		} catch {
			// Invite still resolves if DocOnChain photo lookup fails.
		}
		return {
			token: row.token,
			subOrganizationUuid: row.subOrganizationUuid,
			name: row.name,
			photoUrl,
			qlegalSubOrgId: row.qlegalSubOrgId ?? null,
		}
	}

	async submit(input: { token: string; firstName: string; lastName: string; email: string }) {
		const row = await this.ensureInviteHasQlegalSubOrg(await this.findActiveInvite(input.token))

		const email = input.email.trim().toLowerCase()
		const firstName = input.firstName.trim()
		const lastName = input.lastName.trim()
		if (!email || !firstName || !lastName) {
			throw new BadRequestException("First name, last name, and email are required")
		}

		await this.assertEmailEligibleForEnpOrgInvite(email)

		const role = env.DOCONCHAIN_ORGANIZATION_MEMBER_ROLE?.trim() || "Member"
		await this.dc.joinMemberToDoconchainSubOrganization({
			email,
			firstName,
			lastName,
			role,
			doconchainOrganizationId: row.doconchainOrganizationId,
			subOrganizationUuid: row.subOrganizationUuid,
		})

		const now = new Date()
		await db
			.insert(doconchainSubOrgInviteClaims)
			.values({
				inviteId: row.id,
				email,
				firstName,
				lastName,
				doconchainJoinedAt: now,
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: [doconchainSubOrgInviteClaims.inviteId, doconchainSubOrgInviteClaims.email],
				set: {
					firstName,
					lastName,
					doconchainJoinedAt: now,
					updatedAt: now,
					claimedAt: null,
					userId: null,
				},
			})

		if (row.qlegalSubOrgId) {
			await this.attachExistingEnpByEmail(email, row.qlegalSubOrgId)
		}

		return {
			ok: true as const,
			message: `You have been added to ${row.name}.`,
			subOrganizationName: row.name,
		}
	}

	async findPendingFirmClaimForEmail(email: string): Promise<PendingFirmInviteClaim | null> {
		const normalized = email.trim().toLowerCase()
		if (!normalized) return null

		const [row] = await db
			.select({
				claimId: doconchainSubOrgInviteClaims.id,
				inviteId: doconchainSubOrgInviteClaims.inviteId,
				qlegalSubOrgId: doconchainSubOrgInvites.qlegalSubOrgId,
				subOrganizationName: doconchainSubOrgInvites.name,
			})
			.from(doconchainSubOrgInviteClaims)
			.innerJoin(
				doconchainSubOrgInvites,
				eq(doconchainSubOrgInviteClaims.inviteId, doconchainSubOrgInvites.id)
			)
			.where(
				and(
					eq(doconchainSubOrgInviteClaims.email, normalized),
					isNull(doconchainSubOrgInviteClaims.claimedAt),
					isNull(doconchainSubOrgInvites.revokedAt),
					sql`${doconchainSubOrgInvites.qlegalSubOrgId} is not null`
				)
			)
			.orderBy(sql`${doconchainSubOrgInviteClaims.doconchainJoinedAt} desc`)
			.limit(1)

		if (!row?.qlegalSubOrgId) return null
		return {
			claimId: row.claimId,
			inviteId: row.inviteId,
			qlegalSubOrgId: row.qlegalSubOrgId,
			subOrganizationName: row.subOrganizationName,
		}
	}

	async claimPendingInvitesForUser(userId: string, email: string): Promise<void> {
		const pending = await this.findPendingFirmClaimForEmail(email)
		if (!pending) return
		await this.attachEnpUserToFirm(userId, pending.qlegalSubOrgId)
	}

	/**
	 * Heal ENPs who joined DocOnChain (claim exists) but never got firmSubOrgId
	 * (e.g. admin add-member early-return before attach was fixed).
	 */
	async healFirmMembershipFromInviteClaims(userId: string, email: string): Promise<void> {
		const normalized = email.trim().toLowerCase()
		if (!normalized || !userId.trim()) return

		const [enp] = await db
			.select({
				firmSubOrgId: enpProfiles.firmSubOrgId,
				subOrgId: enpProfiles.subOrgId,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (!enp) return
		if (enp.firmSubOrgId) return

		const [sub] = await db
			.select({ kind: subOrgs.kind })
			.from(subOrgs)
			.where(eq(subOrgs.id, enp.subOrgId))
			.limit(1)
		if (sub?.kind === "firm") return

		const [row] = await db
			.select({ qlegalSubOrgId: doconchainSubOrgInvites.qlegalSubOrgId })
			.from(doconchainSubOrgInviteClaims)
			.innerJoin(
				doconchainSubOrgInvites,
				eq(doconchainSubOrgInviteClaims.inviteId, doconchainSubOrgInvites.id)
			)
			.where(
				and(
					eq(doconchainSubOrgInviteClaims.email, normalized),
					isNull(doconchainSubOrgInvites.revokedAt),
					sql`${doconchainSubOrgInvites.qlegalSubOrgId} is not null`
				)
			)
			.orderBy(desc(doconchainSubOrgInviteClaims.doconchainJoinedAt))
			.limit(1)

		if (!row?.qlegalSubOrgId) return
		await this.attachEnpUserToFirm(userId, row.qlegalSubOrgId)
	}

	/**
	 * Sub-org admin QR / transfer may only add existing Electronic Notaries.
	 * Unknown emails and client accounts are rejected.
	 */
	async assertEmailEligibleForEnpOrgInvite(email: string): Promise<void> {
		const normalized = email.trim().toLowerCase()
		if (!normalized) return

		const [user] = await db
			.select({ id: users.id })
			.from(users)
			.where(and(sql`lower(${users.email}) = ${normalized}`, isNull(users.deletedAt)))
			.limit(1)
		const [enp] = user
			? await db
					.select({ userId: enpProfiles.userId })
					.from(enpProfiles)
					.where(eq(enpProfiles.userId, user.id))
					.limit(1)
			: [null]
		const message = messageForOrgInviteEligibility(
			decideOrgInviteEligibility({
				userExists: Boolean(user),
				hasEnpProfile: Boolean(enp),
			})
		)
		if (message) {
			throw new BadRequestException(message)
		}
	}

	/** Link an existing QLegal ENP to the firm as soon as they join the DocOnChain sub-org. */
	async attachExistingEnpByEmail(email: string, qlegalSubOrgId: string): Promise<boolean> {
		const normalized = email.trim().toLowerCase()
		const firmId = qlegalSubOrgId.trim()
		if (!normalized || !firmId) return false

		const [user] = await db
			.select({ id: users.id })
			.from(users)
			.where(and(sql`lower(${users.email}) = ${normalized}`, isNull(users.deletedAt)))
			.limit(1)
		if (!user) return false

		return this.attachEnpUserToFirm(user.id, firmId)
	}

	private async attachEnpUserToFirm(userId: string, firmSubOrgId: string): Promise<boolean> {
		// T-014 H1: staff (any platform role, incl. sub_org_admin) never become a firm's ENP. Covers
		// enterprise transfers, DocOnChain joins/claims and the session-time heal.
		const [account] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		if (account?.platformRole && account.platformRole !== "none") {
			this.log.warn(
				`Refused ENP firm attach for staff account ${userId} (role ${account.platformRole}) to ${firmSubOrgId}`
			)
			return false
		}
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [currentSub] = enp
			? await db.select().from(subOrgs).where(eq(subOrgs.id, enp.subOrgId)).limit(1)
			: [null]
		const decision = decideAttachEnpToFirm({
			enp: enp ? { subOrgId: enp.subOrgId, firmSubOrgId: enp.firmSubOrgId } : null,
			currentSub: currentSub
				? {
						id: currentSub.id,
						kind: currentSub.kind,
						ownerId: currentSub.ownerId,
						deletedAt: currentSub.deletedAt,
					}
				: null,
			userId,
			firmSubOrgId,
		})
		if (decision.action === "noop") return false

		const now = new Date()
		if (decision.action === "already-member") {
			// Heal legacy rows still sitting on the firm org without firmSubOrgId
			if (enp && enp.subOrgId === firmSubOrgId && !enp.firmSubOrgId) {
				const personalId = await this.ensurePersonalOrgForEnp(userId, enp, now)
				await db
					.update(enpProfiles)
					.set({
						subOrgId: personalId,
						firmSubOrgId,
						subOrgJoinedAt: now,
						updatedAt: now,
					})
					.where(eq(enpProfiles.userId, userId))
			}
			await this.markPendingClaimsClaimed(userId, firmSubOrgId)
			await this.activateFirmWorkspace(userId, now)
			return true
		}

		const attached = await db.transaction(async tx => {
			// L-a: re-check the role under a row lock; staff promotion locks the same row.
			const [locked] = await tx
				.select({ platformRole: users.platformRole })
				.from(users)
				.where(eq(users.id, userId))
				.for("update")
			if (locked?.platformRole && locked.platformRole !== "none") return false
			let personalId = enp!.subOrgId
			const [personalOrg] = await tx
				.select({ id: subOrgs.id, kind: subOrgs.kind, deletedAt: subOrgs.deletedAt })
				.from(subOrgs)
				.where(eq(subOrgs.id, personalId))
				.limit(1)

			if (!personalOrg || personalOrg.kind !== "personal" || personalOrg.deletedAt) {
				personalId = await this.ensurePersonalOrgForEnp(userId, enp!, now, tx)
			}

			await tx
				.update(enpProfiles)
				.set({
					subOrgId: personalId,
					firmSubOrgId,
					subOrgJoinedAt: now,
					updatedAt: now,
				})
				.where(eq(enpProfiles.userId, userId))
			return true
		})
		if (!attached) {
			this.log.warn(`Refused ENP firm attach for staff account ${userId} to ${firmSubOrgId}`)
			return false
		}
		await this.markPendingClaimsClaimed(userId, firmSubOrgId)
		await this.activateFirmWorkspace(userId, now)
		return true
	}

	/** Session workspace wins over the user row, so both must move or the sidebar stays personal. */
	private async activateFirmWorkspace(userId: string, now: Date) {
		await db
			.update(users)
			.set({ activeWorkspace: "firm", updatedAt: now })
			.where(eq(users.id, userId))
		await db
			.update(sessions)
			.set({ activeWorkspace: "firm", updatedAt: now })
			.where(eq(sessions.userId, userId))
	}

	private async ensurePersonalOrgForEnp(
		userId: string,
		enp: { firstName?: string | null; lastName?: string | null },
		now: Date,
		tx: typeof db = db
	): Promise<string> {
		const [existing] = await tx
			.select({ id: subOrgs.id })
			.from(subOrgs)
			.where(
				and(eq(subOrgs.ownerId, userId), eq(subOrgs.kind, "personal"), isNull(subOrgs.deletedAt))
			)
			.orderBy(desc(subOrgs.createdAt))
			.limit(1)
		if (existing) return existing.id

		const name = `${enp.firstName ?? ""} ${enp.lastName ?? ""}`.trim() || "ENP workspace"
		const [created] = await tx
			.insert(subOrgs)
			.values({
				ownerId: userId,
				name: `${name} (Personal)`,
				kind: "personal",
				createdAt: now,
				updatedAt: now,
			})
			.returning({ id: subOrgs.id })
		if (!created) throw new Error("Failed to create personal ENP workspace")
		return created.id
	}

	/**
	 * Drop QLegal firm membership after an admin removes the person from the
	 * DocOnChain sub-org so they no longer use firm branding, invite QR, or pairing.
	 */
	async detachExistingEnpByEmail(email: string, qlegalSubOrgId: string): Promise<boolean> {
		const normalized = email.trim().toLowerCase()
		const firmId = qlegalSubOrgId.trim()
		if (!normalized || !firmId) return false

		const [user] = await db
			.select({ id: users.id })
			.from(users)
			.where(and(sql`lower(${users.email}) = ${normalized}`, isNull(users.deletedAt)))
			.limit(1)
		if (!user) return false

		return this.detachEnpUserFromFirm(user.id, firmId)
	}

	/** True when this email still has an ENP profile on the given Quanby firm. */
	async isEnpEmailOnFirm(email: string, qlegalSubOrgId: string): Promise<boolean> {
		const normalized = email.trim().toLowerCase()
		const firmId = qlegalSubOrgId.trim()
		if (!normalized || !firmId) return false

		const [row] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.innerJoin(users, eq(enpProfiles.userId, users.id))
			.where(
				and(sql`lower(${users.email}) = ${normalized}`, isNull(users.deletedAt), enpInFirm(firmId))
			)
			.limit(1)
		return Boolean(row)
	}

	private async detachEnpUserFromFirm(userId: string, firmSubOrgId: string): Promise<boolean> {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [firm] = await db.select().from(subOrgs).where(eq(subOrgs.id, firmSubOrgId)).limit(1)
		const [personalSub] = await db
			.select({ id: subOrgs.id })
			.from(subOrgs)
			.where(and(eq(subOrgs.ownerId, userId), eq(subOrgs.kind, "personal")))
			.orderBy(desc(subOrgs.createdAt))
			.limit(1)
		const decision = decideDetachEnpFromFirm({
			enp: enp ? { subOrgId: enp.firmSubOrgId ?? enp.subOrgId } : null,
			firm: firm ? { id: firm.id, ownerId: firm.ownerId } : null,
			personalSub: personalSub ?? null,
			userId,
			firmSubOrgId,
		})
		if (decision.action === "noop") {
			await this.clearClientFirmMembership(userId, firmSubOrgId)
			await this.invalidatePendingFirmClaimsForUser(userId, firmSubOrgId)
			return false
		}

		const now = new Date()
		await db.transaction(async tx => {
			let personalId = decision.restorePersonalId
			if (personalId) {
				await tx
					.update(subOrgs)
					.set({ deletedAt: null, updatedAt: now })
					.where(eq(subOrgs.id, personalId))
			} else {
				const name = `${enp?.firstName ?? ""} ${enp?.lastName ?? ""}`.trim() || "ENP workspace"
				const [created] = await tx
					.insert(subOrgs)
					.values({
						ownerId: userId,
						name,
						kind: "personal",
						createdAt: now,
						updatedAt: now,
					})
					.returning({ id: subOrgs.id })
				if (!created) throw new Error("Failed to create personal workspace after leaving the firm")
				personalId = created.id
			}

			await tx
				.update(enpProfiles)
				.set({
					subOrgId: personalId,
					firmSubOrgId: null,
					clientJoinToken: null,
					onboardingPartnerLocked: false,
					updatedAt: now,
				})
				.where(eq(enpProfiles.userId, userId))

			await tx
				.update(clientProfiles)
				.set({ firmSubOrgId: null, invitedByEnpUserId: null, updatedAt: now })
				.where(
					and(eq(clientProfiles.userId, userId), eq(clientProfiles.firmSubOrgId, firmSubOrgId))
				)
		})
		await this.invalidatePendingFirmClaimsForUser(userId, firmSubOrgId)
		return true
	}

	/** Prevent profile/bootstrap claim paths from re-attaching a removed ENP to the firm. */
	private async invalidatePendingFirmClaimsForUser(
		userId: string,
		firmSubOrgId: string
	): Promise<void> {
		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const email = user?.email?.trim().toLowerCase() ?? ""
		if (!email) return

		const inviteRows = await db
			.select({ id: doconchainSubOrgInvites.id })
			.from(doconchainSubOrgInvites)
			.where(eq(doconchainSubOrgInvites.qlegalSubOrgId, firmSubOrgId))
		if (inviteRows.length === 0) return

		// Delete rather than mark claimed: healFirmMembershipFromInviteClaims re-attaches from any claim row.
		await db.delete(doconchainSubOrgInviteClaims).where(
			and(
				inArray(
					doconchainSubOrgInviteClaims.inviteId,
					inviteRows.map(invite => invite.id)
				),
				eq(doconchainSubOrgInviteClaims.email, email)
			)
		)
	}

	private async clearClientFirmMembership(userId: string, firmSubOrgId: string): Promise<void> {
		const now = new Date()
		await db
			.update(clientProfiles)
			.set({ firmSubOrgId: null, invitedByEnpUserId: null, updatedAt: now })
			.where(and(eq(clientProfiles.userId, userId), eq(clientProfiles.firmSubOrgId, firmSubOrgId)))
	}

	private async markPendingClaimsClaimed(userId: string, firmSubOrgId: string): Promise<void> {
		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const pending = await this.findPendingFirmClaimForEmail(user?.email ?? "")
		if (pending?.qlegalSubOrgId === firmSubOrgId) {
			await this.markClaimClaimed(pending.claimId, userId)
		}
	}

	async markClaimClaimed(claimId: string, userId: string): Promise<void> {
		const now = new Date()
		await db
			.update(doconchainSubOrgInviteClaims)
			.set({ userId, claimedAt: now, updatedAt: now })
			.where(eq(doconchainSubOrgInviteClaims.id, claimId))
	}

	private async ensureInviteHasQlegalSubOrg(
		row: typeof doconchainSubOrgInvites.$inferSelect
	): Promise<typeof doconchainSubOrgInvites.$inferSelect> {
		if (row.qlegalSubOrgId) {
			const [existing] = await db
				.select()
				.from(subOrgs)
				.where(eq(subOrgs.id, row.qlegalSubOrgId))
				.limit(1)
			if (existing && !existing.deletedAt) return row
		}

		const actorUserId = row.createdByUserId?.trim()
		if (!actorUserId) {
			throw new BadRequestException(
				"This invite is not linked to a Quanby sub-organization yet. Ask your administrator to refresh the invite QR."
			)
		}

		const now = new Date()
		const [firm] = await db
			.insert(subOrgs)
			.values({
				ownerId: actorUserId,
				name: row.name.trim(),
				kind: "firm",
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!firm) throw new Error("Failed to create Quanby firm sub-organization for invite")

		const [updated] = await db
			.update(doconchainSubOrgInvites)
			.set({ qlegalSubOrgId: firm.id, updatedAt: now })
			.where(eq(doconchainSubOrgInvites.id, row.id))
			.returning()
		if (!updated) throw new Error("Failed to link invite to Quanby sub-organization")
		return updated
	}

	private async findActiveInvite(token: string) {
		const trimmed = token.trim()
		if (!trimmed) throw new BadRequestException("Invite token is required")
		const [row] = await db
			.select()
			.from(doconchainSubOrgInvites)
			.where(
				and(eq(doconchainSubOrgInvites.token, trimmed), isNull(doconchainSubOrgInvites.revokedAt))
			)
			.limit(1)
		if (!row) throw new NotFoundException("Invite link is invalid or has been revoked")
		return row
	}
}
