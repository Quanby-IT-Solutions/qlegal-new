import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common"
import { and, eq, isNull, sql } from "drizzle-orm"

import {
	doconchainSubOrgInviteClaims,
	doconchainSubOrgInvites,
	enpProfiles,
	subOrgs,
	users,
} from "@repo/db/schema"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { db } from "@/common/database/database.client"

import { decideAttachEnpToFirm } from "./lib/attach-enp-to-firm"

export type PendingFirmInviteClaim = {
	claimId: string
	inviteId: string
	qlegalSubOrgId: string
	subOrganizationName: string
}

@Injectable()
export class DoconchainInviteService {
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

		await this.dc.joinMemberToDoconchainSubOrganization({
			email,
			firstName,
			lastName,
			role: "Member",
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
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [currentSub] = enp
			? await db.select().from(subOrgs).where(eq(subOrgs.id, enp.subOrgId)).limit(1)
			: [null]
		const decision = decideAttachEnpToFirm({
			enp: enp ? { subOrgId: enp.subOrgId } : null,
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
			await this.markPendingClaimsClaimed(userId, firmSubOrgId)
			return true
		}

		await db.transaction(async tx => {
			await tx
				.update(enpProfiles)
				.set({ subOrgId: firmSubOrgId, updatedAt: now })
				.where(eq(enpProfiles.userId, userId))

			if (decision.softDeletePersonalId) {
				await tx
					.update(subOrgs)
					.set({ deletedAt: now, updatedAt: now })
					.where(eq(subOrgs.id, decision.softDeletePersonalId))
			}
		})
		await this.markPendingClaimsClaimed(userId, firmSubOrgId)
		return true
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
