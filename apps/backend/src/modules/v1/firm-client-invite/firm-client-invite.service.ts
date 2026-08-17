import {
	BadRequestException,
	ForbiddenException,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { hashPassword } from "better-auth/crypto"
import { and, desc, eq, isNull, sql } from "drizzle-orm"
import { randomUUID } from "node:crypto"

import { accounts, clientProfiles, enpProfiles, firmClientInvites, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl } from "@/config/env.config"
import { tenantSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"
import {
	firmSubOrgIdForEnpUser,
	firmSubOrgIdForOwner,
} from "@/modules/v1/sub-orgs/lib/firm-scope"
import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"

import { FIRM_CLIENT_INVITE_TTL_MS, hashFirmClientInviteToken, newFirmClientInviteToken } from "./lib/invite-token"

type FirmOrgRow = typeof subOrgs.$inferSelect
type EmailInviteRow = typeof firmClientInvites.$inferSelect

function splitDisplayName(name: string): { firstName: string; lastName: string } {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "Client", lastName: "" }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "" }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

function toInviteDto(row: typeof firmClientInvites.$inferSelect) {
	return {
		id: row.id,
		subOrgId: row.subOrgId,
		email: row.email,
		expiresAt: row.expiresAt.toISOString(),
		acceptedAt: row.acceptedAt?.toISOString() ?? null,
		userId: row.userId,
		createdAt: row.createdAt.toISOString(),
	}
}

@Injectable()
export class FirmClientInviteService {
	private readonly log = new Logger(FirmClientInviteService.name)

	constructor(@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter) {}

	private assertTenantOrg(subOrgId: string, ctx: QlegalSessionContext | null | undefined): void {
		const scope = tenantSubOrgIds(ctx)
		if (scope && !scope.includes(subOrgId)) {
			throw new ForbiddenException("You can only invite clients to your own firm")
		}
	}

	private async requireFirm(subOrgId: string) {
		const [org] = await db
			.select()
			.from(subOrgs)
			.where(and(eq(subOrgs.id, subOrgId), isNull(subOrgs.deletedAt)))
			.limit(1)
		if (!org) throw new NotFoundException("Sub-organization not found")
		if (org.kind !== "firm") {
			throw new BadRequestException("Clients can only be invited to a law firm")
		}
		return org
	}

	async invite(
		input: { subOrgId: string; email: string; name?: string },
		ctx: QlegalSessionContext | null | undefined
	) {
		this.assertTenantOrg(input.subOrgId, ctx)
		const org = await this.requireFirm(input.subOrgId)
		const email = input.email.trim().toLowerCase()
		const displayName = input.name?.trim() || email.split("@")[0] || "Client"

		const [existingUser] = await db
			.select()
			.from(users)
			.where(sql`lower(${users.email}) = ${email}`)
			.limit(1)
		if (existingUser) {
			const [enp] = await db
				.select({ userId: enpProfiles.userId })
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, existingUser.id))
				.limit(1)
			if (enp) {
				throw new BadRequestException("This email belongs to an Electronic Notary Public")
			}
			const [client] = await db
				.select({ firmSubOrgId: clientProfiles.firmSubOrgId })
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, existingUser.id))
				.limit(1)
			if (client?.firmSubOrgId && client.firmSubOrgId !== org.id) {
				throw new BadRequestException("This client already belongs to another law firm")
			}
			if (client?.firmSubOrgId === org.id) {
				throw new BadRequestException("This client is already a member of this firm")
			}
		}

		const [openInvite] = await db
			.select()
			.from(firmClientInvites)
			.where(
				and(
					eq(firmClientInvites.subOrgId, org.id),
					sql`lower(${firmClientInvites.email}) = ${email}`,
					isNull(firmClientInvites.acceptedAt)
				)
			)
			.limit(1)

		const { token, tokenHash } = newFirmClientInviteToken()
		const now = new Date()
		const expiresAt = new Date(now.getTime() + FIRM_CLIENT_INVITE_TTL_MS)
		let row: typeof firmClientInvites.$inferSelect
		if (openInvite) {
			const [updated] = await db
				.update(firmClientInvites)
				.set({
					tokenHash,
					expiresAt,
					userId: existingUser?.id ?? openInvite.userId,
					updatedAt: now,
				})
				.where(eq(firmClientInvites.id, openInvite.id))
				.returning()
			if (!updated) throw new BadRequestException("Failed to refresh invite")
			row = updated
		} else {
			const [inserted] = await db
				.insert(firmClientInvites)
				.values({
					subOrgId: org.id,
					email,
					tokenHash,
					expiresAt,
					userId: existingUser?.id ?? null,
					createdAt: now,
					updatedAt: now,
				})
				.returning()
			if (!inserted) throw new BadRequestException("Failed to create invite")
			row = inserted
		}

		await this.sendInviteEmail({
			email,
			name: existingUser?.name || displayName,
			orgName: org.name,
			token,
		})
		return toInviteDto(row)
	}

	async list(subOrgId: string, ctx: QlegalSessionContext | null | undefined) {
		this.assertTenantOrg(subOrgId, ctx)
		await this.requireFirm(subOrgId)
		const rows = await db
			.select()
			.from(firmClientInvites)
			.where(eq(firmClientInvites.subOrgId, subOrgId))
			.orderBy(desc(firmClientInvites.createdAt))
		return rows.map(toInviteDto)
	}

	async resend(id: string, ctx: QlegalSessionContext | null | undefined) {
		const [invite] = await db.select().from(firmClientInvites).where(eq(firmClientInvites.id, id)).limit(1)
		if (!invite) throw new NotFoundException("Invite not found")
		this.assertTenantOrg(invite.subOrgId, ctx)
		if (invite.acceptedAt) {
			throw new BadRequestException("This invite has already been accepted")
		}
		const org = await this.requireFirm(invite.subOrgId)
		const { token, tokenHash } = newFirmClientInviteToken()
		const now = new Date()
		await db
			.update(firmClientInvites)
			.set({
				tokenHash,
				expiresAt: new Date(now.getTime() + FIRM_CLIENT_INVITE_TTL_MS),
				updatedAt: now,
			})
			.where(eq(firmClientInvites.id, invite.id))
		await this.sendInviteEmail({
			email: invite.email,
			name: invite.email,
			orgName: org.name,
			token,
		})
		return { ok: true as const, inviteEmail: invite.email }
	}

	async ensureJoinLink(ctx: QlegalSessionContext | null | undefined) {
		if (!ctx?.userId) {
			throw new ForbiddenException("Authentication required")
		}
		let firmId: string | null = null
		if (ctx.role === "enp") {
			firmId = await firmSubOrgIdForEnpUser(ctx.userId)
		} else if (ctx.role === "sub_org_admin") {
			firmId = await firmSubOrgIdForOwner(ctx.userId)
		} else {
			throw new ForbiddenException("Only firm notaries can share a client invite QR")
		}
		if (!firmId) {
			throw new ForbiddenException("Client invite QR is only available for notaries in a law firm")
		}
		const org = await this.requireFirm(firmId)
		if (org.clientJoinToken) {
			return {
				inviteUrl: this.joinUrl(org.clientJoinToken),
				orgName: org.name,
			}
		}
		const { token } = newFirmClientInviteToken()
		const now = new Date()
		await db
			.update(subOrgs)
			.set({ clientJoinToken: token, updatedAt: now })
			.where(eq(subOrgs.id, org.id))
		return {
			inviteUrl: this.joinUrl(token),
			orgName: org.name,
		}
	}

	async resolve(token: string) {
		const source = await this.resolveJoinSource(token)
		if (source.kind === "qr") {
			return {
				token,
				kind: "qr" as const,
				email: null,
				orgName: source.org.name,
				needsPassword: true,
			}
		}
		const invite = source.invite
		const [org] = await db
			.select({ name: subOrgs.name })
			.from(subOrgs)
			.where(eq(subOrgs.id, invite.subOrgId))
			.limit(1)
		let needsPassword = true
		if (invite.userId) {
			const [credential] = await db
				.select({ userId: accounts.userId })
				.from(accounts)
				.where(and(eq(accounts.userId, invite.userId), eq(accounts.providerId, "credential")))
				.limit(1)
			needsPassword = !credential
		} else {
			const [existingUser] = await db
				.select({ id: users.id })
				.from(users)
				.where(sql`lower(${users.email}) = ${invite.email}`)
				.limit(1)
			if (existingUser) {
				const [credential] = await db
					.select({ userId: accounts.userId })
					.from(accounts)
					.where(and(eq(accounts.userId, existingUser.id), eq(accounts.providerId, "credential")))
					.limit(1)
				needsPassword = !credential
			}
		}
		return {
			token,
			kind: "email" as const,
			email: invite.email,
			orgName: org?.name ?? "Law firm",
			needsPassword,
		}
	}

	async accept(input: { token: string; email?: string; password?: string; name?: string }) {
		const source = await this.resolveJoinSource(input.token)
		if (source.kind === "qr") {
			return this.acceptQrJoin(source.org, input)
		}
		return this.acceptEmailInvite(source.invite, input)
	}

	private async acceptQrJoin(
		org: FirmOrgRow,
		input: { email?: string; password?: string; name?: string }
	) {
		const email = input.email?.trim().toLowerCase() ?? ""
		if (!email) {
			throw new BadRequestException("Email is required to join this firm")
		}
		return this.joinClientToFirm({
			subOrgId: org.id,
			email,
			password: input.password,
			name: input.name,
			emailInvite: null,
		})
	}

	private async acceptEmailInvite(
		invite: EmailInviteRow,
		input: { password?: string; name?: string }
	) {
		return this.joinClientToFirm({
			subOrgId: invite.subOrgId,
			email: invite.email,
			password: input.password,
			name: input.name,
			emailInvite: invite,
			existingUserId: invite.userId,
		})
	}

	private async joinClientToFirm(args: {
		subOrgId: string
		email: string
		password?: string
		name?: string
		emailInvite: EmailInviteRow | null
		existingUserId?: string | null
	}) {
		const now = new Date()
		const email = args.email
		let userId = args.existingUserId ?? null
		if (!userId) {
			const [existing] = await db
				.select({ id: users.id })
				.from(users)
				.where(sql`lower(${users.email}) = ${email}`)
				.limit(1)
			userId = existing?.id ?? null
		}

		if (!userId) {
			const password = args.password?.trim() ?? ""
			if (password.length < 8) {
				throw new BadRequestException("Password must be at least 8 characters")
			}
			const displayName = args.name?.trim() || email.split("@")[0] || "Client"
			const { firstName, lastName } = splitDisplayName(displayName)
			const passwordHash = await hashPassword(password)
			userId = randomUUID()
			await db.transaction(async tx => {
				await tx.insert(users).values({
					id: userId!,
					name: displayName,
					email,
					emailVerified: true,
					platformRole: "none",
					createdAt: now,
					updatedAt: now,
				})
				await tx.insert(accounts).values({
					id: randomUUID(),
					accountId: userId!,
					providerId: "credential",
					userId: userId!,
					password: passwordHash,
					createdAt: now,
					updatedAt: now,
				})
				await tx.insert(clientProfiles).values({
					userId: userId!,
					firstName,
					lastName,
					firmSubOrgId: args.subOrgId,
					updatedAt: now,
				})
				if (args.emailInvite) {
					await tx
						.update(firmClientInvites)
						.set({ acceptedAt: now, userId, updatedAt: now })
						.where(eq(firmClientInvites.id, args.emailInvite.id))
				}
			})
			return {
				ok: true as const,
				message: "You joined the firm. Sign in to continue.",
			}
		}

		const [enp] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (enp) {
			throw new BadRequestException("Electronic Notaries cannot join a firm as a client")
		}

		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		if (client?.firmSubOrgId && client.firmSubOrgId !== args.subOrgId) {
			throw new BadRequestException("This account already belongs to another law firm")
		}
		if (client?.firmSubOrgId === args.subOrgId) {
			if (args.emailInvite && !args.emailInvite.acceptedAt) {
				await db
					.update(firmClientInvites)
					.set({ acceptedAt: now, userId, updatedAt: now })
					.where(eq(firmClientInvites.id, args.emailInvite.id))
			}
			return {
				ok: true as const,
				message: "You already belong to this firm. Sign in to continue.",
			}
		}

		const [credential] = await db
			.select({ userId: accounts.userId })
			.from(accounts)
			.where(and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")))
			.limit(1)
		if (!credential) {
			const password = args.password?.trim() ?? ""
			if (password.length < 8) {
				throw new BadRequestException("Password must be at least 8 characters")
			}
			const passwordHash = await hashPassword(password)
			await db.insert(accounts).values({
				id: randomUUID(),
				accountId: userId,
				providerId: "credential",
				userId,
				password: passwordHash,
				createdAt: now,
				updatedAt: now,
			})
		}

		await db.transaction(async tx => {
			if (client) {
				await tx
					.update(clientProfiles)
					.set({ firmSubOrgId: args.subOrgId, updatedAt: now })
					.where(eq(clientProfiles.userId, userId!))
			} else {
				const [user] = await tx
					.select({ name: users.name })
					.from(users)
					.where(eq(users.id, userId!))
					.limit(1)
				const { firstName, lastName } = splitDisplayName(user?.name || email)
				await tx.insert(clientProfiles).values({
					userId: userId!,
					firstName,
					lastName,
					firmSubOrgId: args.subOrgId,
					updatedAt: now,
				})
			}
			if (args.emailInvite) {
				await tx
					.update(firmClientInvites)
					.set({ acceptedAt: now, userId, updatedAt: now })
					.where(eq(firmClientInvites.id, args.emailInvite.id))
			}
		})

		return {
			ok: true as const,
			message: "You joined the firm. Sign in to continue.",
		}
	}

	private async resolveJoinSource(
		token: string
	): Promise<{ kind: "email"; invite: EmailInviteRow } | { kind: "qr"; org: FirmOrgRow }> {
		const trimmed = token.trim()
		const tokenHash = hashFirmClientInviteToken(trimmed)
		const [invite] = await db
			.select()
			.from(firmClientInvites)
			.where(and(eq(firmClientInvites.tokenHash, tokenHash), isNull(firmClientInvites.acceptedAt)))
			.limit(1)
		if (invite) {
			if (invite.expiresAt.getTime() <= Date.now()) {
				throw new BadRequestException("This invite link has expired")
			}
			return { kind: "email", invite }
		}
		const [org] = await db
			.select()
			.from(subOrgs)
			.where(
				and(
					eq(subOrgs.clientJoinToken, trimmed),
					eq(subOrgs.kind, "firm"),
					isNull(subOrgs.deletedAt)
				)
			)
			.limit(1)
		if (!org) {
			throw new NotFoundException("This invite link is invalid or has already been used")
		}
		return { kind: "qr", org }
	}

	private joinUrl(token: string): string {
		return `${publicAppUrl()}/join/firm/${token}`
	}

	private async sendInviteEmail(input: {
		email: string
		name: string
		orgName: string
		token: string
	}): Promise<void> {
		const inviteUrl = `${publicAppUrl()}/join/firm/${input.token}`
		try {
			await this.email.sendTransactional(input.email, "firm_client_invite", {
				name: input.name,
				orgName: input.orgName,
				inviteUrl,
			})
		} catch (err) {
			this.log.warn(
				`Failed to send firm client invite to ${input.email}: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
		}
	}
}
