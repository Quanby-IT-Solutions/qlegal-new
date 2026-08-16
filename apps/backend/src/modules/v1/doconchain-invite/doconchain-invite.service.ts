import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common"
import { and, eq, gt, isNull, sql } from "drizzle-orm"

import {
	auditEvents,
	doconchainSubOrgInviteClaims,
	doconchainSubOrgInvites,
	enpProfiles,
	subOrgs,
} from "@repo/db/schema"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { db } from "@/common/database/database.client"
import { inviteTokenMatchesHash, sha256Hex } from "@/common/security/invite-token"
import { isEnpOnboardingComplete } from "@/modules/v1/onboarding/derive-onboarding-step"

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
			token,
			subOrganizationUuid: row.subOrganizationUuid,
			name: row.name,
			photoUrl,
		}
	}

	async submit(input: { token: string; firstName: string; lastName: string; email: string }) {
		const activeInvite = await this.findActiveInvite(input.token)

		const email = input.email.trim().toLowerCase()
		const firstName = input.firstName.trim()
		const lastName = input.lastName.trim()
		if (!email || !firstName || !lastName) {
			throw new BadRequestException("First name, last name, and email are required")
		}

		const consumedAt = new Date()
		const [consumed] = await db
			.update(doconchainSubOrgInvites)
			.set({ consumedAt, updatedAt: consumedAt })
			.where(
				and(
					eq(doconchainSubOrgInvites.id, activeInvite.id),
					eq(doconchainSubOrgInvites.tokenHash, activeInvite.tokenHash),
					isNull(doconchainSubOrgInvites.consumedAt),
					isNull(doconchainSubOrgInvites.revokedAt),
					gt(doconchainSubOrgInvites.expiresAt, consumedAt)
				)
			)
			.returning()
		if (!consumed) {
			await this.auditInviteRejection(
				activeInvite.id,
				activeInvite.expiresAt.getTime() <= consumedAt.getTime() ? "expired" : "consumed"
			)
			throw new NotFoundException("Invite link is invalid, expired, or already used")
		}
		const row = await this.ensureInviteHasQlegalSubOrg(consumed)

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

		await db.insert(auditEvents).values({
			actorUserId: null,
			subOrgId: row.qlegalSubOrgId,
			eventType: "doconchain_sub_org_invite_redeemed",
			targetTable: "doconchain_sub_org_invites",
			targetId: row.id,
			payload: null,
			occurredAt: consumedAt,
		})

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
		const normalized = email.trim().toLowerCase()
		if (!normalized) return

		const pending = await this.findPendingFirmClaimForEmail(normalized)
		if (!pending) return

		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) return

		if (enp.subOrgId === pending.qlegalSubOrgId) {
			await this.markClaimClaimed(pending.claimId, userId)
			return
		}

		if (isEnpOnboardingComplete(enp)) return

		const [currentSub] = await db
			.select()
			.from(subOrgs)
			.where(eq(subOrgs.id, enp.subOrgId))
			.limit(1)
		if (!currentSub || currentSub.deletedAt) return

		const now = new Date()
		await db.transaction(async tx => {
			await tx
				.update(enpProfiles)
				.set({ subOrgId: pending.qlegalSubOrgId, updatedAt: now })
				.where(eq(enpProfiles.userId, userId))

			if (
				currentSub.kind === "personal" &&
				currentSub.ownerId === userId &&
				currentSub.id !== pending.qlegalSubOrgId
			) {
				await tx
					.update(subOrgs)
					.set({ deletedAt: now, updatedAt: now })
					.where(eq(subOrgs.id, currentSub.id))
			}

			await tx
				.update(doconchainSubOrgInviteClaims)
				.set({ userId, claimedAt: now, updatedAt: now })
				.where(eq(doconchainSubOrgInviteClaims.id, pending.claimId))
		})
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
		const tokenHash = sha256Hex(trimmed)
		const [row] = await db
			.select()
			.from(doconchainSubOrgInvites)
			.where(eq(doconchainSubOrgInvites.tokenHash, tokenHash))
			.limit(1)
		if (!row || !inviteTokenMatchesHash(trimmed, row.tokenHash) || row.revokedAt) {
			throw new NotFoundException("Invite link is invalid or has been revoked")
		}
		if (row.consumedAt) {
			await this.auditInviteRejection(row.id, "consumed")
			throw new NotFoundException("Invite link is invalid, expired, or already used")
		}
		if (row.expiresAt.getTime() <= Date.now()) {
			await this.auditInviteRejection(row.id, "expired")
			throw new NotFoundException("Invite link is invalid, expired, or already used")
		}
		return row
	}

	private async auditInviteRejection(inviteId: string, reason: "expired" | "consumed") {
		await db.insert(auditEvents).values({
			actorUserId: null,
			subOrgId: null,
			eventType: "doconchain_sub_org_invite_redemption_rejected",
			targetTable: "doconchain_sub_org_invites",
			targetId: inviteId,
			payload: { reason },
		})
	}
}
