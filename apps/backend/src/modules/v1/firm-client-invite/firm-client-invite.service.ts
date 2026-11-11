import {
	BadRequestException,
	ForbiddenException,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm"

import {
	clientProfiles,
	enpProfiles,
	firmClientInvites,
	sessions,
	subOrgs,
	users,
} from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl } from "@/config/env.config"
import { tenantSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"
import { firmSubOrgIdForEnpUser, loadFirmBranding } from "@/modules/v1/sub-orgs/lib/firm-scope"

import {
	FIRM_CLIENT_INVITE_TTL_MS,
	hashFirmClientInviteToken,
	newFirmClientInviteToken,
} from "./lib/invite-token"

type FirmOrgRow = typeof subOrgs.$inferSelect
type EmailInviteRow = typeof firmClientInvites.$inferSelect

function splitDisplayName(name: string): { firstName: string; lastName: string } {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "Client", lastName: "" }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "" }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

function toInviteDto(
	row: typeof firmClientInvites.$inferSelect,
	name: string | null = null,
	invitedByEnpName: string | null = null
) {
	return {
		id: row.id,
		subOrgId: row.subOrgId,
		email: row.email,
		name,
		invitedByEnpName,
		expiresAt: row.expiresAt.toISOString(),
		acceptedAt: row.acceptedAt?.toISOString() ?? null,
		userId: row.userId,
		createdAt: row.createdAt.toISOString(),
	}
}

function clientDisplayName(
	firstName: string | null | undefined,
	lastName: string | null | undefined,
	userName: string | null | undefined
): string | null {
	const fromProfile = [firstName, lastName].filter(Boolean).join(" ").trim()
	if (fromProfile) return fromProfile
	const fromUser = userName?.trim()
	return fromUser || null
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
		const [inviteRows, memberRows] = await Promise.all([
			db
				.select()
				.from(firmClientInvites)
				.where(eq(firmClientInvites.subOrgId, subOrgId))
				.orderBy(desc(firmClientInvites.createdAt)),
			db
				.select({
					userId: users.id,
					email: users.email,
					userName: users.name,
					firstName: clientProfiles.firstName,
					lastName: clientProfiles.lastName,
					invitedByEnpUserId: clientProfiles.invitedByEnpUserId,
					createdAt: clientProfiles.createdAt,
					updatedAt: clientProfiles.updatedAt,
				})
				.from(clientProfiles)
				.innerJoin(users, eq(clientProfiles.userId, users.id))
				.where(and(eq(clientProfiles.firmSubOrgId, subOrgId), isNull(users.deletedAt)))
				.orderBy(desc(clientProfiles.updatedAt)),
		])

		const invitedByIds = [
			...new Set(
				[
					...inviteRows.map(row => row.invitedByEnpUserId),
					...memberRows.map(row => row.invitedByEnpUserId),
				].filter((id): id is string => Boolean(id?.trim()))
			),
		]
		const enpNames = await this.enpDisplayNames(invitedByIds)

		type FirmClientInviteListItem = Omit<ReturnType<typeof toInviteDto>, "expiresAt"> & {
			expiresAt: string | null
		}
		const byEmail = new Map<string, FirmClientInviteListItem>()
		for (const row of inviteRows) {
			byEmail.set(
				row.email.trim().toLowerCase(),
				toInviteDto(row, null, enpNames.get(row.invitedByEnpUserId ?? "") ?? null)
			)
		}
		for (const member of memberRows) {
			const email = member.email.trim().toLowerCase()
			if (!email) continue
			const existing = byEmail.get(email)
			const invitedByEnpUserId = member.invitedByEnpUserId ?? null
			const name = clientDisplayName(member.firstName, member.lastName, member.userName)
			const joinedAt = existing?.acceptedAt ?? member.updatedAt.toISOString()
			byEmail.set(email, {
				id: existing?.id ?? `member:${member.userId}`,
				subOrgId,
				email: member.email,
				name,
				invitedByEnpName:
					enpNames.get(invitedByEnpUserId ?? "") ?? existing?.invitedByEnpName ?? null,
				expiresAt: existing?.expiresAt ?? null,
				acceptedAt: joinedAt,
				userId: member.userId,
				createdAt: existing?.createdAt ?? member.createdAt.toISOString(),
			})
		}

		return [...byEmail.values()].toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
	}

	async resend(id: string, ctx: QlegalSessionContext | null | undefined) {
		const [invite] = await db
			.select()
			.from(firmClientInvites)
			.where(eq(firmClientInvites.id, id))
			.limit(1)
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
		if (ctx.role !== "enp") {
			throw new ForbiddenException("Only firm notaries can share a client invite QR")
		}
		const firmId = await firmSubOrgIdForEnpUser(ctx.userId)
		if (!firmId) {
			throw new ForbiddenException("Client invite QR is only available for notaries in a law firm")
		}
		const org = await this.requireFirm(firmId)
		const [enp] = await db
			.select({ clientJoinToken: enpProfiles.clientJoinToken })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, ctx.userId))
			.limit(1)
		if (!enp) {
			throw new ForbiddenException("Client invite QR is only available for notaries in a law firm")
		}
		if (enp.clientJoinToken) {
			return {
				inviteUrl: this.joinUrl(enp.clientJoinToken),
				orgName: org.name,
			}
		}
		const { token } = newFirmClientInviteToken()
		const now = new Date()
		await db
			.update(enpProfiles)
			.set({ clientJoinToken: token, updatedAt: now })
			.where(eq(enpProfiles.userId, ctx.userId))
		return {
			inviteUrl: this.joinUrl(token),
			orgName: org.name,
		}
	}

	async resolve(token: string) {
		const source = await this.resolveJoinSource(token)
		if (source.kind === "qr") {
			const branding = await loadFirmBranding(source.org.id)
			return {
				token,
				kind: "qr" as const,
				email: null,
				orgName: branding?.name ?? source.org.name,
				photoUrl: branding?.logoUrl ?? null,
			}
		}
		const invite = source.invite
		const branding = await loadFirmBranding(invite.subOrgId)
		return {
			token,
			kind: "email" as const,
			email: invite.email,
			orgName: branding?.name ?? "Organization",
			photoUrl: branding?.logoUrl ?? null,
		}
	}

	async accept(input: { token: string; firstName: string; lastName: string; email: string }) {
		const firstName = input.firstName.trim()
		const lastName = input.lastName.trim()
		const email = input.email.trim().toLowerCase()
		if (!firstName || !lastName || !email) {
			throw new BadRequestException("First name, last name, and email are required")
		}

		const source = await this.resolveJoinSource(input.token)
		if (source.kind === "email" && email !== source.invite.email.trim().toLowerCase()) {
			throw new BadRequestException("Use the email this invite was sent to")
		}

		const orgId = source.kind === "qr" ? source.org.id : source.invite.subOrgId
		const orgName = source.kind === "qr" ? source.org.name : await this.orgName(orgId)
		const invitedByEnpUserId =
			source.kind === "qr" ? source.invitedByEnpUserId : source.invite.invitedByEnpUserId
		return this.recordClientJoin({
			subOrgId: orgId,
			orgName,
			email,
			firstName,
			lastName,
			emailInvite: source.kind === "email" ? source.invite : null,
			invitedByEnpUserId,
		})
	}

	async attachAuthenticatedClientToFirm(args: {
		userId: string
		subOrgId: string
		invitedByEnpUserId?: string | null
	}): Promise<void> {
		const [user] = await db
			.select({ name: users.name, email: users.email })
			.from(users)
			.where(eq(users.id, args.userId))
			.limit(1)
		if (!user) throw new NotFoundException("User not found")

		const { firstName, lastName } = splitDisplayName(user.name ?? user.email)
		await this.attachExistingClientToFirm({
			userId: args.userId,
			subOrgId: args.subOrgId,
			firstName,
			lastName,
			emailInvite: null,
			invitedByEnpUserId: args.invitedByEnpUserId ?? null,
		})
	}

	async leaveOrganization(
		ctx: QlegalSessionContext | null | undefined
	): Promise<{ ok: true; orgName: string | null }> {
		if (!ctx?.userId) {
			throw new ForbiddenException("Authentication required")
		}

		const [enp] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, ctx.userId))
			.limit(1)
		if (enp) {
			throw new BadRequestException("Electronic Notaries cannot leave a firm as a client")
		}

		const [client] = await db
			.select({ firmSubOrgId: clientProfiles.firmSubOrgId })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, ctx.userId))
			.limit(1)
		if (!client?.firmSubOrgId) {
			throw new BadRequestException("You are not linked to a law firm organization")
		}

		const branding = await loadFirmBranding(client.firmSubOrgId)
		await db
			.update(clientProfiles)
			.set({
				firmSubOrgId: null,
				invitedByEnpUserId: null,
				updatedAt: new Date(),
			})
			.where(eq(clientProfiles.userId, ctx.userId))

		return { ok: true as const, orgName: branding?.name ?? null }
	}

	async claimPendingInvitesForUser(userId: string, email: string): Promise<void> {
		const normalized = email.trim().toLowerCase()
		if (!userId || !normalized) return

		const [enp] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		if (enp) return

		const rows = await db
			.select()
			.from(firmClientInvites)
			.where(sql`lower(${firmClientInvites.email}) = ${normalized}`)
			.orderBy(desc(firmClientInvites.createdAt))
		const now = Date.now()
		const openInvite = rows.find(row => !row.acceptedAt && row.expiresAt.getTime() > now)
		const acceptedInvite = rows.find(row => Boolean(row.acceptedAt))
		const invite = openInvite ?? acceptedInvite
		if (!invite) return

		const { firstName, lastName } = splitDisplayName((await this.userName(userId)) || normalized)
		try {
			await this.attachExistingClientToFirm({
				userId,
				subOrgId: invite.subOrgId,
				firstName,
				lastName,
				emailInvite: invite,
				invitedByEnpUserId: invite.invitedByEnpUserId,
			})
		} catch (err) {
			if (err instanceof BadRequestException) return
			throw err
		}
	}

	private async recordClientJoin(args: {
		subOrgId: string
		orgName: string
		email: string
		firstName: string
		lastName: string
		emailInvite: EmailInviteRow | null
		invitedByEnpUserId: string | null
	}) {
		const [existing] = await db
			.select({ id: users.id })
			.from(users)
			.where(sql`lower(${users.email}) = ${args.email}`)
			.limit(1)

		if (existing) {
			await this.attachExistingClientToFirm({
				userId: existing.id,
				subOrgId: args.subOrgId,
				firstName: args.firstName,
				lastName: args.lastName,
				emailInvite: args.emailInvite,
				invitedByEnpUserId: args.invitedByEnpUserId,
			})
			return {
				ok: true as const,
				message: `You have been added to ${args.orgName}.`,
				orgName: args.orgName,
			}
		}

		if (!args.emailInvite) {
			await this.ensurePendingQrInvite(args.subOrgId, args.email, args.invitedByEnpUserId)
		}

		return {
			ok: true as const,
			message: `You have been added to ${args.orgName}.`,
			orgName: args.orgName,
		}
	}

	private async attachExistingClientToFirm(args: {
		userId: string
		subOrgId: string
		firstName: string
		lastName: string
		emailInvite: EmailInviteRow | null
		invitedByEnpUserId: string | null
	}) {
		const [enp] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, args.userId))
			.limit(1)
		if (enp) {
			throw new BadRequestException("Electronic Notaries cannot join a firm as a client")
		}

		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, args.userId))
			.limit(1)
		if (client?.firmSubOrgId && client.firmSubOrgId !== args.subOrgId) {
			if (await this.isActiveFirm(client.firmSubOrgId)) {
				throw new BadRequestException("This account already belongs to another law firm")
			}
		}

		const now = new Date()
		const joiningFirm = client?.firmSubOrgId !== args.subOrgId
		await db.transaction(async tx => {
			if (client) {
				const shouldSetFirm = client.firmSubOrgId !== args.subOrgId
				const shouldSetInviter = Boolean(args.invitedByEnpUserId) && !client.invitedByEnpUserId
				if (shouldSetFirm || shouldSetInviter) {
					await tx
						.update(clientProfiles)
						.set({
							...(shouldSetFirm ? { firmSubOrgId: args.subOrgId } : {}),
							...(shouldSetInviter ? { invitedByEnpUserId: args.invitedByEnpUserId } : {}),
							updatedAt: now,
						})
						.where(eq(clientProfiles.userId, args.userId))
				}
			} else {
				await tx.insert(clientProfiles).values({
					userId: args.userId,
					firstName: args.firstName,
					lastName: args.lastName,
					firmSubOrgId: args.subOrgId,
					invitedByEnpUserId: args.invitedByEnpUserId,
					updatedAt: now,
				})
			}
			if (args.emailInvite && !args.emailInvite.acceptedAt) {
				await tx
					.update(firmClientInvites)
					.set({
						acceptedAt: now,
						userId: args.userId,
						invitedByEnpUserId: args.emailInvite.invitedByEnpUserId ?? args.invitedByEnpUserId,
						updatedAt: now,
					})
					.where(eq(firmClientInvites.id, args.emailInvite.id))
			}
			if (joiningFirm) {
				// Otherwise the client stays in Personal and uploads go to the public pool, not the firm.
				await tx
					.update(users)
					.set({ activeWorkspace: "firm", updatedAt: now })
					.where(eq(users.id, args.userId))
				await tx
					.update(sessions)
					.set({ activeWorkspace: "firm", updatedAt: now })
					.where(eq(sessions.userId, args.userId))
			}
		})
	}

	private async isActiveFirm(subOrgId: string): Promise<boolean> {
		const [org] = await db
			.select({ id: subOrgs.id })
			.from(subOrgs)
			.where(and(eq(subOrgs.id, subOrgId), eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
			.limit(1)
		return Boolean(org)
	}

	private async ensurePendingQrInvite(
		subOrgId: string,
		email: string,
		invitedByEnpUserId: string | null
	): Promise<void> {
		const [openInvite] = await db
			.select()
			.from(firmClientInvites)
			.where(
				and(
					eq(firmClientInvites.subOrgId, subOrgId),
					sql`lower(${firmClientInvites.email}) = ${email}`,
					isNull(firmClientInvites.acceptedAt)
				)
			)
			.limit(1)
		const now = new Date()
		const expiresAt = new Date(now.getTime() + FIRM_CLIENT_INVITE_TTL_MS)
		if (openInvite) {
			await db
				.update(firmClientInvites)
				.set({
					expiresAt,
					invitedByEnpUserId: openInvite.invitedByEnpUserId ?? invitedByEnpUserId,
					updatedAt: now,
				})
				.where(eq(firmClientInvites.id, openInvite.id))
			return
		}
		const { tokenHash } = newFirmClientInviteToken()
		await db.insert(firmClientInvites).values({
			subOrgId,
			email,
			tokenHash,
			expiresAt,
			invitedByEnpUserId,
			createdAt: now,
			updatedAt: now,
		})
	}

	private async orgName(subOrgId: string): Promise<string> {
		const [org] = await db
			.select({ name: subOrgs.name })
			.from(subOrgs)
			.where(eq(subOrgs.id, subOrgId))
			.limit(1)
		return org?.name ?? "Organization"
	}

	private async userName(userId: string): Promise<string | null> {
		const [row] = await db
			.select({ name: users.name })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		return row?.name ?? null
	}

	private async resolveJoinSource(
		token: string
	): Promise<
		| { kind: "email"; invite: EmailInviteRow }
		| { kind: "qr"; org: FirmOrgRow; invitedByEnpUserId: string | null }
	> {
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
		const [enp] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.clientJoinToken, trimmed))
			.limit(1)
		if (enp) {
			const firmId = await firmSubOrgIdForEnpUser(enp.userId)
			if (!firmId) {
				throw new NotFoundException("This notary is no longer part of a law firm")
			}
			const org = await this.requireFirm(firmId)
			return { kind: "qr", org, invitedByEnpUserId: enp.userId }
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
		return { kind: "qr", org, invitedByEnpUserId: null }
	}

	private async enpDisplayNames(userIds: string[]): Promise<Map<string, string>> {
		const names = new Map<string, string>()
		if (userIds.length === 0) return names
		const rows = await db
			.select({
				userId: enpProfiles.userId,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				userName: users.name,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(enpProfiles.userId, users.id))
			.where(inArray(enpProfiles.userId, userIds))
			.orderBy(enpProfiles.lastName)
		for (const row of rows) {
			const name = clientDisplayName(row.firstName, row.lastName, row.userName)
			if (name) names.set(row.userId, name)
		}
		return names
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
