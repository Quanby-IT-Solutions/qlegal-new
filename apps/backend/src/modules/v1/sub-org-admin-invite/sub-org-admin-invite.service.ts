import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { hashPassword } from "better-auth/crypto"
import { and, eq, isNull, sql } from "drizzle-orm"

import { accounts, subOrgAdminInvites, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { hashSubOrgAdminInviteToken } from "./lib/invite-token"

const NO_PENDING_SUB_ORG_ADMIN_MESSAGE = "No pending sub-organization admin account for this email"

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

	/**
	 * When a sub-org is created, the admin email may be reserved as a `users` row
	 * without a credential account. Normal Better Auth sign-up then fails with
	 * "User already exists". This completes that provisioned account so sign-up /
	 * sign-in work with the password chosen on the public register form.
	 *
	 * T-009 M-A: this route is anonymous, so the caller must prove they hold the emailed invite:
	 * a valid, unexpired, unused token whose invite is for this email and this user's firm. It never
	 * adds a password to an account that already has any sign-in (password or Google/OAuth), and
	 * the token is spent in the same transaction as the password, so it works once.
	 */
	async completeSignup(input: { token: string; email: string; password: string; name?: string }) {
		const email = input.email.trim().toLowerCase()
		const displayName = input.name?.trim()
		const invite = await this.findActiveInvite(input.token)
		if (invite.email.trim().toLowerCase() !== email) {
			throw new NotFoundException(NO_PENDING_SUB_ORG_ADMIN_MESSAGE)
		}

		const [user] = await db
			.select({
				id: users.id,
				platformRole: users.platformRole,
				deletedAt: users.deletedAt,
			})
			.from(users)
			.where(sql`lower(${users.email}) = ${email}`)
			.limit(1)

		if (
			!user ||
			user.deletedAt ||
			user.platformRole !== "sub_org_admin" ||
			(invite.userId && invite.userId !== user.id)
		) {
			throw new NotFoundException(NO_PENDING_SUB_ORG_ADMIN_MESSAGE)
		}

		const [ownedFirm] = await db
			.select({ id: subOrgs.id })
			.from(subOrgs)
			.where(
				and(
					eq(subOrgs.id, invite.subOrgId),
					eq(subOrgs.ownerId, user.id),
					eq(subOrgs.kind, "firm"),
					isNull(subOrgs.deletedAt)
				)
			)
			.limit(1)
		if (!ownedFirm) {
			throw new NotFoundException(NO_PENDING_SUB_ORG_ADMIN_MESSAGE)
		}

		return this.setPasswordForExistingUser({
			userId: user.id,
			inviteId: invite.id,
			password: input.password,
			name: displayName,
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
		const name = input.adminName?.trim() || email

		const [conflict] = await db
			.select({
				id: users.id,
				platformRole: users.platformRole,
				deletedAt: users.deletedAt,
			})
			.from(users)
			.where(sql`lower(${users.email}) = ${email}`)
			.limit(1)
		if (conflict) {
			if (
				conflict.deletedAt ||
				(conflict.platformRole !== "none" && conflict.platformRole !== "sub_org_admin")
			) {
				throw new BadRequestException(
					"An account with this email already exists. Sign in instead, or use the public sign-up page."
				)
			}
			return this.attachExistingAccount({
				userId: conflict.id,
				inviteId: input.inviteId,
				subOrgId: input.subOrgId,
				password,
				name,
			})
		}

		const userId = randomUUID()
		const passwordHash = await hashPassword(password)
		const now = new Date()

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

	/** Promote a client (or unfinished admin) who already signed up with the invited email. */
	private async attachExistingAccount(input: {
		userId: string
		inviteId: string
		subOrgId: string
		password: string
		name: string
	}) {
		const passwordHash = await hashPassword(input.password)
		const now = new Date()
		const [credential] = await db
			.select({ id: accounts.id })
			.from(accounts)
			.where(and(eq(accounts.userId, input.userId), eq(accounts.providerId, "credential")))
			.limit(1)

		await db.transaction(async tx => {
			if (credential) {
				await tx
					.update(accounts)
					.set({ password: passwordHash, updatedAt: now })
					.where(eq(accounts.id, credential.id as string))
			} else {
				await tx.insert(accounts).values({
					id: randomUUID(),
					accountId: input.userId,
					providerId: "credential",
					userId: input.userId,
					password: passwordHash,
					createdAt: now,
					updatedAt: now,
				})
			}
			await tx
				.update(users)
				.set({
					name: input.name,
					platformRole: "sub_org_admin",
					emailVerified: true,
					updatedAt: now,
				})
				.where(eq(users.id, input.userId))
			await tx
				.update(subOrgs)
				.set({ ownerId: input.userId, updatedAt: now })
				.where(
					and(eq(subOrgs.id, input.subOrgId), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt))
				)
			await tx
				.update(subOrgAdminInvites)
				.set({ userId: input.userId, acceptedAt: now, updatedAt: now })
				.where(eq(subOrgAdminInvites.id, input.inviteId))
		})

		return {
			ok: true as const,
			message: "Account ready. You can now sign in to manage your sub-organization.",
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

		// T-009 M-A: any sign-in at all (password or Google/OAuth) means the person already has a
		// way in; never add a password next to it from an invite.
		const [existingAccount] = await db
			.select({ userId: accounts.userId })
			.from(accounts)
			.where(eq(accounts.userId, input.userId))
			.limit(1)
		if (existingAccount) {
			if (input.inviteId) {
				await db
					.update(subOrgAdminInvites)
					.set({ acceptedAt: new Date(), updatedAt: new Date() })
					.where(eq(subOrgAdminInvites.id, input.inviteId))
			}
			throw new BadRequestException(
				"This account can already sign in. Sign in with your existing email and password or Google."
			)
		}

		const passwordHash = await hashPassword(password)
		const now = new Date()
		await db.transaction(async tx => {
			if (input.inviteId) {
				// Spend the invite first: a second use (or a race) finds it already accepted.
				const spent = await tx
					.update(subOrgAdminInvites)
					.set({ acceptedAt: now, updatedAt: now, userId: input.userId })
					.where(
						and(eq(subOrgAdminInvites.id, input.inviteId), isNull(subOrgAdminInvites.acceptedAt))
					)
					.returning({ id: subOrgAdminInvites.id })
				if (spent.length === 0) {
					throw new NotFoundException("This invite link is invalid or has already been used")
				}
			}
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
			if (!input.inviteId) {
				await tx
					.update(subOrgAdminInvites)
					.set({ acceptedAt: now, updatedAt: now, userId: input.userId })
					.where(
						and(eq(subOrgAdminInvites.userId, input.userId), isNull(subOrgAdminInvites.acceptedAt))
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
