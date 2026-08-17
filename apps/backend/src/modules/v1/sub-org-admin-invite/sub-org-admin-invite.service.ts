import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { hashPassword } from "better-auth/crypto"
import { and, eq, isNull } from "drizzle-orm"

import { accounts, subOrgAdminInvites, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { hashSubOrgAdminInviteToken } from "./lib/invite-token"

@Injectable()
export class SubOrgAdminInviteService {
	async resolve(token: string) {
		const invite = await this.findActiveInvite(token)
		const [user] = await db
			.select({ name: users.name, email: users.email })
			.from(users)
			.where(eq(users.id, invite.userId))
			.limit(1)
		const [org] = await db
			.select({ name: subOrgs.name })
			.from(subOrgs)
			.where(eq(subOrgs.id, invite.subOrgId))
			.limit(1)
		return {
			token,
			email: user?.email ?? invite.email,
			name: user?.name ?? invite.email,
			orgName: org?.name ?? "Sub-organization",
		}
	}

	async accept(input: { token: string; password: string }) {
		const invite = await this.findActiveInvite(input.token)
		const password = input.password.trim()
		if (password.length < 8) {
			throw new BadRequestException("Password must be at least 8 characters")
		}

		const [existingCredential] = await db
			.select({ userId: accounts.userId })
			.from(accounts)
			.where(and(eq(accounts.userId, invite.userId), eq(accounts.providerId, "credential")))
			.limit(1)
		if (existingCredential) {
			if (!invite.acceptedAt) {
				await db
					.update(subOrgAdminInvites)
					.set({ acceptedAt: new Date(), updatedAt: new Date() })
					.where(eq(subOrgAdminInvites.id, invite.id))
			}
			throw new BadRequestException("This invite has already been accepted")
		}

		const passwordHash = await hashPassword(password)
		const now = new Date()
		await db.transaction(async tx => {
			await tx.insert(accounts).values({
				id: randomUUID(),
				accountId: invite.userId,
				providerId: "credential",
				userId: invite.userId,
				password: passwordHash,
				createdAt: now,
				updatedAt: now,
			})
			await tx
				.update(subOrgAdminInvites)
				.set({ acceptedAt: now, updatedAt: now })
				.where(eq(subOrgAdminInvites.id, invite.id))
		})

		return {
			ok: true as const,
			message: "Password set. You can now sign in to manage your sub-organization.",
		}
	}

	private async findActiveInvite(token: string) {
		const tokenHash = hashSubOrgAdminInviteToken(token.trim())
		const [invite] = await db
			.select()
			.from(subOrgAdminInvites)
			.where(
				and(eq(subOrgAdminInvites.tokenHash, tokenHash), isNull(subOrgAdminInvites.acceptedAt))
			)
			.limit(1)
		if (!invite) {
			throw new NotFoundException("This invite link is invalid or has already been used")
		}
		if (invite.expiresAt.getTime() <= Date.now()) {
			throw new BadRequestException("This invite link has expired")
		}
		return invite
	}
}
