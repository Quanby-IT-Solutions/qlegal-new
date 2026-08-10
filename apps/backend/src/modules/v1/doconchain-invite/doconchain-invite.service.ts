import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common"
import { and, eq, isNull } from "drizzle-orm"

import { doconchainSubOrgInvites } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"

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

	async submit(input: {
		token: string
		firstName: string
		lastName: string
		email: string
	}) {
		const row = await this.findActiveInvite(input.token)
		const email = input.email.trim().toLowerCase()
		const firstName = input.firstName.trim()
		const lastName = input.lastName.trim()
		if (!email || !firstName || !lastName) {
			throw new BadRequestException("First name, last name, and email are required")
		}

		try {
			await this.dc.autoJoinMemberToOrganization({
				email,
				firstName,
				lastName,
				role: "Member",
				organizationId: row.doconchainOrganizationId,
			})
		} catch (directErr) {
			// Fallback: join parent then move into the target sub-org (same as admin transfer).
			const parentOrganizationId = env.DOCONCHAIN_ORGANIZATION_ID?.trim()
			if (!parentOrganizationId) {
				throw directErr instanceof Error
					? directErr
					: new Error("Failed to join DocOnChain sub-organization")
			}
			await this.dc.autoJoinMemberToOrganization({
				email,
				firstName,
				lastName,
				role: "Member",
				organizationId: parentOrganizationId,
			})
			const members = await this.dc.fetchOrganizationMembers()
			const match = members.find(m => m.email.trim().toLowerCase() === email)
			if (!match) {
				throw new Error(
					`Joined parent org but could not find member ${email} to move into the sub-organization`
				)
			}
			await this.dc.moveOrganizationMember({
				memberId: match.id,
				organizationId: row.doconchainOrganizationId,
				role: "Member",
			})
		}

		return {
			ok: true as const,
			message: `You have been added to ${row.name}.`,
			subOrganizationName: row.name,
		}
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
