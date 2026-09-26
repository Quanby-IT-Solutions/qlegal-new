import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { hashPassword } from "better-auth/crypto"
import { and, eq, isNull, sql } from "drizzle-orm"

import { accounts, subOrgAdminInvites, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { hashSubOrgAdminInviteToken } from "./lib/invite-token"

@Injectable()
export class SubOrgAdminInviteService {
	async resolve(token: string) {
		const invite = await this.findActiveInvite(token)
		const [user] = invite.userId
			? await db
					.select({ name: users.name, email: users.email })
					.from(users)
					.where(eq(users.id, invite.userId))
					.limit(1)
			: [null]
		const [org] = await db
			.select({ name: subOrgs.name })
			.from(subOrgs)
			.where(eq(subOrgs.id, invite.subOrgId))
			.limit(1)
		return {
			token,
			email: user?.email ?? invite.email,
			name: user?.name ?? invite.adminName ?? invite.email,
			orgName: org?.name ?? "Sub-organization",
		}
	}

	async accept(input: { token: string; password: string }) {
		const invite = await this.findActiveInvite(input.token)
		return this.setPasswordForProvisionedAdmin({
			userId: invite.userId,
			inviteId: invite.id,
			password: input.password,
		})
	}

	/**
	 * When a sub-org is created, the admin email is reserved as a `users` row
	 * without a credential account. Normal Better Auth sign-up then fails with
	 * "User already exists". This completes that provisioned account so sign-up /
	 * sign-in work with the password chosen on the public register form.
	 */
	async completeSignup(input: { email: string; password: string; name?: string }) {
		const email = input.email.trim().toLowerCase()
		const displayName = input.name?.trim()

		const [user] = await db
			.select({
				id: users.id,
				platformRole: users.platformRole,
				deletedAt: users.deletedAt,
			})
			.from(users)
			.where(sql`lower(${users.email}) = ${email}`)
			.limit(1)

		if (!user || user.deletedAt || user.platformRole !== "sub_org_admin") {
			throw new NotFoundException("No pending sub-organization admin account for this email")
		}

		const [ownedFirm] = await db
			.select({ id: subOrgs.id })
			.from(subOrgs)
			.where(and(eq(subOrgs.ownerId, user.id), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
			.limit(1)
		if (!ownedFirm) {
			throw new NotFoundException("No pending sub-organization admin account for this email")
		}

		const [invite] = await db
			.select({ id: subOrgAdminInvites.id, acceptedAt: subOrgAdminInvites.acceptedAt })
			.from(subOrgAdminInvites)
			.where(eq(subOrgAdminInvites.userId, user.id))
			.limit(1)

		const result = await this.setPasswordForProvisionedAdmin({
			userId: user.id,
			inviteId: invite && !invite.acceptedAt ? invite.id : null,
			password: input.password,
			name: displayName,
		})

		return result
	}

	private async setPasswordForProvisionedAdmin(input: {
		userId: string
		inviteId: string | null
		password: string
		name?: string
	}) {
		const password = input.password.trim()
		if (password.length < 8) {
			throw new BadRequestException("Password must be at least 8 characters")
		}

		if (invite.userId) {
			return this.setPasswordForExistingUser({
				userId: invite.userId,
				inviteId: invite.id,
				password,
			})
		}

		return this.createAccountFromPlaceholderInvite({
			inviteId: invite.id,
			subOrgId: invite.subOrgId,
			email: invite.email,
			adminName: invite.adminName,
			password,
		})
	}

	private async createAccountFromPlaceholderInvite(input: {
		inviteId: string
		subOrgId: string
		email: string
		adminName: string | null | undefined
		password: string
	}) {
		const email = input.email.trim().toLowerCase()
		const password = input.password.trim()
		if (password.length < 8) {
			throw new BadRequestException("Password must be at least 8 characters")
		}

		const [conflict] = await db
			.select({ id: users.id })
			.from(users)
			.where(sql`lower(${users.email}) = ${email}`)
			.limit(1)
		if (conflict) {
			throw new BadRequestException(
				"An account with this email already exists. Sign in instead, or use the public sign-up page."
			)
		}

		const userId = randomUUID()
		const passwordHash = await hashPassword(password)
		const now = new Date()
		const name = input.adminName?.trim() || email

		await db.transaction(async tx => {
			await tx.insert(users).values({
				id: userId,
				name,
				email,
				emailVerified: true,
				platformRole: "sub_org_admin",
				createdAt: now,
				updatedAt: now,
			})
			await tx.insert(accounts).values({
				id: randomUUID(),
				accountId: userId,
				providerId: "credential",
				userId,
				password: passwordHash,
				createdAt: now,
				updatedAt: now,
			})
			await tx
				.update(subOrgs)
				.set({ ownerId: userId, updatedAt: now })
				.where(
					and(eq(subOrgs.id, input.subOrgId), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt))
				)
			await tx
				.update(subOrgAdminInvites)
				.set({
					userId,
					acceptedAt: now,
					updatedAt: now,
				})
				.where(eq(subOrgAdminInvites.id, input.inviteId))
		})

		return {
			ok: true as const,
			message: "Account created. You can now sign in to manage your sub-organization.",
		}
	}

	private async setPasswordForExistingUser(input: {
		userId: string
		inviteId: string | null
		password: string
		name?: string
	}) {
		const password = input.password.trim()
		if (password.length < 8) {
			throw new BadRequestException("Password must be at least 8 characters")
		}

		const [existingCredential] = await db
			.select({ userId: accounts.userId })
			.from(accounts)
			.where(and(eq(accounts.userId, input.userId), eq(accounts.providerId, "credential")))
			.limit(1)
		if (existingCredential) {
			if (input.inviteId) {
				await db
					.update(subOrgAdminInvites)
					.set({ acceptedAt: new Date(), updatedAt: new Date() })
					.where(eq(subOrgAdminInvites.id, input.inviteId))
			}
			throw new BadRequestException(
				"This invite has already been accepted. Sign in with your email and password."
			)
		}

		const passwordHash = await hashPassword(password)
		const now = new Date()
		await db.transaction(async tx => {
			await tx.insert(accounts).values({
				id: randomUUID(),
				accountId: input.userId,
				providerId: "credential",
				userId: input.userId,
				password: passwordHash,
				createdAt: now,
				updatedAt: now,
			})
			if (input.name) {
				await tx
					.update(users)
					.set({ name: input.name, platformRole: "sub_org_admin", updatedAt: now })
					.where(eq(users.id, input.userId))
			} else {
				await tx
					.update(users)
					.set({ platformRole: "sub_org_admin", updatedAt: now })
					.where(eq(users.id, input.userId))
			}
			if (input.inviteId) {
				await tx
					.update(subOrgAdminInvites)
					.set({ acceptedAt: now, updatedAt: now, userId: input.userId })
					.where(eq(subOrgAdminInvites.id, input.inviteId))
			} else {
				await tx
					.update(subOrgAdminInvites)
					.set({ acceptedAt: now, updatedAt: now, userId: input.userId })
					.where(
						and(
							eq(subOrgAdminInvites.userId, input.userId),
							isNull(subOrgAdminInvites.acceptedAt)
						)
					)
			}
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
