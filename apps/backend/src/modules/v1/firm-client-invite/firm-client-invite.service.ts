import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { and, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm"

import type { EnterpriseClient, EnterpriseClientStatus } from "@repo/contracts"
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
import { isUniqueViolation } from "@/common/database/pg-errors"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl } from "@/config/env.config"
import { enterpriseAdminSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"
import { firmSubOrgIdForEnpUser, loadFirmBranding } from "@/modules/v1/sub-orgs/lib/firm-scope"

import {
	FIRM_CLIENT_INVITE_TTL_MS,
	hashFirmClientInviteToken,
	newFirmClientInviteToken,
} from "./lib/invite-token"

/** T-014 H1 (design §7.5): ENP or staff sessions can't join a firm as a client. */
export const CLIENT_JOIN_ONLY_MESSAGE = "This join link is for clients."

const INVITE_NOT_PENDING_MESSAGE = "This invite is no longer pending"

export const QR_JOIN_RACE_MESSAGE =
	"A confirmation for this email is already on its way. Check your inbox."

/** Minimum gap between confirmation emails for the same anonymous QR join. */
const QR_JOIN_RESEND_THROTTLE_MS = 60 * 1000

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
		const scope = enterpriseAdminSubOrgIds(ctx)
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
		ctx: QlegalSessionContext | null | undefined,
		opts: { invitedByUserId?: string | null } = {}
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
			// T-014: staff / platform accounts are never invited as clients.
			if (existingUser.platformRole && existingUser.platformRole !== "none") {
				throw new BadRequestException(
					"Can't invite this email. This email belongs to a staff account and can't be invited as a client."
				)
			}
			const [enp] = await db
				.select({ userId: enpProfiles.userId })
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, existingUser.id))
				.limit(1)
			if (enp) {
				throw new BadRequestException(
					"Can't invite this email. ENPs join as notaries. Use the ENP join link or Assign ENP instead."
				)
			}
			const [client] = await db
				.select({ firmSubOrgId: clientProfiles.firmSubOrgId })
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, existingUser.id))
				.limit(1)
			if (client?.firmSubOrgId && client.firmSubOrgId !== org.id) {
				throw new BadRequestException(
					"Can't invite this email. This client already belongs to another enterprise. A client can be a member of only one enterprise."
				)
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
					isNull(firmClientInvites.acceptedAt),
					isNull(firmClientInvites.revokedAt)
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
					invitedByUserId: opts.invitedByUserId ?? openInvite.invitedByUserId,
					// An admin re-inviting the email makes it an admin invite (MED1).
					source: "admin",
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
					invitedByUserId: opts.invitedByUserId ?? null,
					source: "admin",
					createdAt: now,
					updatedAt: now,
				})
				.returning()
				.catch((error: unknown) => {
					// A concurrent invite for the same enterprise + email won the pending unique index.
					if (isUniqueViolation(error)) {
						throw new ConflictException("An invite for this email was just sent. Try again.")
					}
					throw error
				})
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
		if (invite.revokedAt) {
			throw new BadRequestException("This invite was revoked")
		}
		const org = await this.requireFirm(invite.subOrgId)
		const { token, tokenHash } = newFirmClientInviteToken()
		const now = new Date()
		// CAS: an accept or revoke that lands first wins; the resend then changes nothing.
		const [resent] = await db
			.update(firmClientInvites)
			.set({
				tokenHash,
				expiresAt: new Date(now.getTime() + FIRM_CLIENT_INVITE_TTL_MS),
				updatedAt: now,
			})
			.where(
				and(
					eq(firmClientInvites.id, invite.id),
					isNull(firmClientInvites.acceptedAt),
					isNull(firmClientInvites.revokedAt)
				)
			)
			.returning({ id: firmClientInvites.id })
		if (!resent) throw new BadRequestException(INVITE_NOT_PENDING_MESSAGE)
		await this.sendInviteEmail({
			email: invite.email,
			name: invite.email,
			orgName: org.name,
			token,
		})
		return { ok: true as const, inviteEmail: invite.email, subOrgId: invite.subOrgId }
	}

	/**
	 * T-014: enterprise clients panel. Members (client_profiles.firm_sub_org_id) and email
	 * invites, one row per email; a member row wins over its invite.
	 */
	async listForEnterprise(
		subOrgId: string,
		ctx: QlegalSessionContext | null | undefined
	): Promise<EnterpriseClient[]> {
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
				.where(and(eq(clientProfiles.firmSubOrgId, subOrgId), isNull(users.deletedAt))),
		])

		const enpInviterIds = [
			...inviteRows.map(row => row.invitedByEnpUserId),
			...memberRows.map(row => row.invitedByEnpUserId),
		].filter((id): id is string => Boolean(id?.trim()))
		const adminInviterIds = inviteRows
			.map(row => row.invitedByUserId)
			.filter((id): id is string => Boolean(id?.trim()))
		const [enpNames, adminNames] = await Promise.all([
			this.enpDisplayNames([...new Set(enpInviterIds)]),
			this.userDisplayNames([...new Set(adminInviterIds)]),
		])
		const inviterName = (adminId: string | null, enpId: string | null) =>
			(adminId ? adminNames.get(adminId) : undefined) ??
			(enpId ? enpNames.get(enpId) : undefined) ??
			null

		const now = Date.now()
		const byEmail = new Map<string, EnterpriseClient>()
		// Newest invite first: keep the newest row per email.
		for (const row of inviteRows) {
			const key = row.email.trim().toLowerCase()
			if (byEmail.has(key)) continue
			const status: EnterpriseClientStatus = row.revokedAt
				? "revoked"
				: row.acceptedAt
					? "joined"
					: row.expiresAt.getTime() <= now
						? "expired"
						: "pending"
			// An accepted invite whose user has since left is not a member any more.
			if (status === "joined") continue
			byEmail.set(key, {
				id: row.id,
				enterpriseId: subOrgId,
				email: row.email,
				name: null,
				status,
				userId: row.userId,
				invitedByName: inviterName(row.invitedByUserId, row.invitedByEnpUserId),
				createdAt: row.createdAt.toISOString(),
				acceptedAt: null,
				expiresAt: row.expiresAt.toISOString(),
				revokedAt: row.revokedAt?.toISOString() ?? null,
			})
		}
		for (const member of memberRows) {
			const key = member.email.trim().toLowerCase()
			if (!key) continue
			const accepted = inviteRows.find(
				row => row.acceptedAt && row.email.trim().toLowerCase() === key
			)
			byEmail.set(key, {
				id: accepted?.id ?? `member:${member.userId}`,
				enterpriseId: subOrgId,
				email: member.email,
				name: clientDisplayName(member.firstName, member.lastName, member.userName),
				status: "joined",
				userId: member.userId,
				invitedByName: inviterName(
					accepted?.invitedByUserId ?? null,
					member.invitedByEnpUserId ?? accepted?.invitedByEnpUserId ?? null
				),
				createdAt: (accepted?.createdAt ?? member.createdAt).toISOString(),
				acceptedAt: (accepted?.acceptedAt ?? member.updatedAt).toISOString(),
				expiresAt: null,
				revokedAt: null,
			})
		}
		return [...byEmail.values()].toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
	}

	/** T-014: revoke a pending (or expired) invite; its link stops working at once. */
	async revoke(id: string, ctx: QlegalSessionContext | null | undefined) {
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
		if (invite.revokedAt) {
			return { ok: true as const, inviteEmail: invite.email, subOrgId: invite.subOrgId }
		}
		const now = new Date()
		// CAS: never revoke an invite that was accepted (or revoked) after the read above.
		const [revoked] = await db
			.update(firmClientInvites)
			.set({ revokedAt: now, updatedAt: now })
			.where(
				and(
					eq(firmClientInvites.id, invite.id),
					isNull(firmClientInvites.acceptedAt),
					isNull(firmClientInvites.revokedAt)
				)
			)
			.returning({ id: firmClientInvites.id })
		if (!revoked) {
			const [current] = await db
				.select({ acceptedAt: firmClientInvites.acceptedAt })
				.from(firmClientInvites)
				.where(eq(firmClientInvites.id, invite.id))
				.limit(1)
			if (current?.acceptedAt) {
				throw new BadRequestException("This invite has already been accepted")
			}
		}
		return { ok: true as const, inviteEmail: invite.email, subOrgId: invite.subOrgId }
	}

	/**
	 * T-014: remove a client from an enterprise. Clears `firm_sub_org_id` only; jobs already
	 * stamped with the firm workspace keep it and can finish.
	 */
	async removeClient(
		input: { subOrgId: string; userId: string },
		ctx: QlegalSessionContext | null | undefined
	) {
		this.assertTenantOrg(input.subOrgId, ctx)
		const org = await this.requireFirm(input.subOrgId)
		const [member] = await db
			.select({ email: users.email, userName: users.name })
			.from(clientProfiles)
			.innerJoin(users, eq(clientProfiles.userId, users.id))
			.where(
				and(
					eq(clientProfiles.userId, input.userId),
					eq(clientProfiles.firmSubOrgId, input.subOrgId)
				)
			)
			.limit(1)
		if (!member) {
			throw new NotFoundException("This client is not a member of this enterprise")
		}
		await db
			.update(clientProfiles)
			.set({ firmSubOrgId: null, invitedByEnpUserId: null, updatedAt: new Date() })
			.where(
				and(
					eq(clientProfiles.userId, input.userId),
					eq(clientProfiles.firmSubOrgId, input.subOrgId)
				)
			)
		try {
			await this.email.sendTransactional(member.email, "firm_client_removed", {
				name: member.userName?.trim() || member.email,
				orgName: org.name,
			})
		} catch (err) {
			this.log.warn(
				`Failed to send client removal notice: ${err instanceof Error ? err.message : String(err)}`
			)
		}
		return { ok: true as const, inviteEmail: member.email, orgName: org.name }
	}

	/**
	 * T-014: the enterprise's own client join link / QR (`sub_orgs.client_join_token`).
	 * `rotate` replaces the token so the old QR and URL stop resolving.
	 */
	async ensureEnterpriseJoinLink(
		subOrgId: string,
		ctx: QlegalSessionContext | null | undefined,
		opts: { rotate?: boolean } = {}
	): Promise<{
		enterpriseId: string
		enterpriseName: string
		inviteUrl: string
		rotated: boolean
	}> {
		this.assertTenantOrg(subOrgId, ctx)
		const org = await this.requireFirm(subOrgId)
		if (org.status !== "active") {
			throw new BadRequestException("This enterprise is not active")
		}
		if (org.clientJoinToken && !opts.rotate) {
			return {
				enterpriseId: org.id,
				enterpriseName: org.name,
				inviteUrl: this.joinUrl(org.clientJoinToken),
				rotated: false,
			}
		}
		const { token } = newFirmClientInviteToken()
		await db
			.update(subOrgs)
			.set({ clientJoinToken: token, updatedAt: new Date() })
			.where(eq(subOrgs.id, org.id))
		return {
			enterpriseId: org.id,
			enterpriseName: org.name,
			inviteUrl: this.joinUrl(token),
			rotated: true,
		}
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

	/**
	 * Public join form. Only a signed-in caller's **own** account is ever attached (F1);
	 * an anonymous submit never changes an existing account. QR joins get a pending invite
	 * whose one-time link is emailed to the address, so the mailbox owner confirms.
	 */
	async accept(
		input: { token: string; firstName: string; lastName: string; email: string },
		ctx?: QlegalSessionContext | null
	) {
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
		const emailInvite = source.kind === "email" ? source.invite : null

		const signedInUserId = ctx?.userId?.trim() || null
		if (signedInUserId) {
			const [caller] = await db
				.select({ email: users.email, platformRole: users.platformRole })
				.from(users)
				.where(eq(users.id, signedInUserId))
				.limit(1)
			if (caller?.platformRole && caller.platformRole !== "none") {
				throw new ForbiddenException(CLIENT_JOIN_ONLY_MESSAGE)
			}
			if (!caller || caller.email.trim().toLowerCase() !== email) {
				throw new BadRequestException(
					"You are signed in with a different email. Use your account email to join."
				)
			}
			await this.attachExistingClientToFirm({
				userId: signedInUserId,
				subOrgId: orgId,
				firstName,
				lastName,
				emailInvite,
				invitedByEnpUserId,
			})
			return {
				ok: true as const,
				status: "joined" as const,
				message: `You have been added to ${orgName}.`,
				orgName,
			}
		}

		// Anonymous: never look up or attach an existing account by the typed email.
		if (source.kind === "qr") {
			await this.ensurePendingQrInvite({
				subOrgId: orgId,
				orgName,
				email,
				name: `${firstName} ${lastName}`.trim(),
				invitedByEnpUserId,
			})
			return {
				ok: true as const,
				status: "check_email" as const,
				message: `Check ${email} for a link to confirm joining ${orgName}.`,
				orgName,
			}
		}
		return {
			ok: true as const,
			status: "sign_in_required" as const,
			message: `Sign in or create an account with ${email} to join ${orgName}.`,
			orgName,
		}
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

		// F2: email-only claims need a proven email; staff accounts never become clients.
		const [account] = await db
			.select({
				email: users.email,
				emailVerified: users.emailVerified,
				platformRole: users.platformRole,
			})
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		if (!account?.emailVerified) return
		if (account.email.trim().toLowerCase() !== normalized) return
		if (account.platformRole && account.platformRole !== "none") return

		const rows = await db
			.select()
			.from(firmClientInvites)
			.where(
				and(
					sql`lower(${firmClientInvites.email}) = ${normalized}`,
					isNull(firmClientInvites.acceptedAt),
					isNull(firmClientInvites.revokedAt),
					eq(firmClientInvites.source, "admin")
				)
			)
			.orderBy(desc(firmClientInvites.createdAt))
		const now = Date.now()
		// Only pending, unexpired, admin-sent invites; an accepted invite is never reused (a client who
		// left stays out). QR-created invites are claimed only through the emailed link (MED1).
		const invite = rows.find(
			row =>
				row.source === "admin" && !row.acceptedAt && !row.revokedAt && row.expiresAt.getTime() > now
		)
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
			// NotFound: a concurrent accept won the invite CAS; the sign-in itself must not fail.
			if (
				err instanceof BadRequestException ||
				err instanceof ForbiddenException ||
				err instanceof NotFoundException
			) {
				return
			}
			throw err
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
		// T-014 H1 (design §7.5): only plain accounts join as clients. Staff (any platform role,
		// including sub_org_admin) and ENPs are refused and their account is left unchanged.
		const [who] = await db
			.select({ platformRole: users.platformRole, enpUserId: enpProfiles.userId })
			.from(users)
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(eq(users.id, args.userId))
			.limit(1)
		if (who?.enpUserId || (who?.platformRole && who.platformRole !== "none")) {
			throw new ForbiddenException(CLIENT_JOIN_ONLY_MESSAGE)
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
			// L-a: re-check the role under a lock on the account row; staff promotion locks it too.
			const [locked] = await tx
				.select({ platformRole: users.platformRole })
				.from(users)
				.where(eq(users.id, args.userId))
				.for("update")
			if (locked?.platformRole && locked.platformRole !== "none") {
				throw new ForbiddenException(CLIENT_JOIN_ONLY_MESSAGE)
			}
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
				// CAS: an invite revoked or accepted since it was read can't be accepted; the whole
				// join rolls back.
				const [accepted] = await tx
					.update(firmClientInvites)
					.set({
						acceptedAt: now,
						userId: args.userId,
						invitedByEnpUserId: args.emailInvite.invitedByEnpUserId ?? args.invitedByEnpUserId,
						updatedAt: now,
					})
					.where(
						and(
							eq(firmClientInvites.id, args.emailInvite.id),
							isNull(firmClientInvites.acceptedAt),
							isNull(firmClientInvites.revokedAt)
						)
					)
					.returning({ id: firmClientInvites.id })
				if (!accepted) {
					throw new NotFoundException("This invite link is invalid or has already been used")
				}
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

	/**
	 * Creates or refreshes the pending invite for an anonymous QR join and emails a fresh
	 * one-time link to that address. Resends are throttled per firm + email.
	 */
	private async ensurePendingQrInvite(args: {
		subOrgId: string
		orgName: string
		email: string
		name: string
		invitedByEnpUserId: string | null
	}): Promise<void> {
		const [openInvite] = await db
			.select()
			.from(firmClientInvites)
			.where(
				and(
					eq(firmClientInvites.subOrgId, args.subOrgId),
					sql`lower(${firmClientInvites.email}) = ${args.email}`,
					isNull(firmClientInvites.acceptedAt),
					isNull(firmClientInvites.revokedAt)
				)
			)
			.limit(1)
		const now = new Date()
		// MED1: a QR submit never rotates (and so never invalidates) a live admin or legacy invite
		// for the same email; the invitee already has that link.
		if (openInvite && openInvite.source !== "qr") {
			if (openInvite.expiresAt.getTime() > now.getTime()) return
			// An expired admin/legacy invite would block every QR join for this email: expire it and
			// send a fresh QR invite instead.
			await this.replaceExpiredInviteWithQr(openInvite.id, args, now)
			return
		}
		if (
			openInvite &&
			openInvite.expiresAt.getTime() > now.getTime() &&
			now.getTime() - openInvite.updatedAt.getTime() < QR_JOIN_RESEND_THROTTLE_MS
		) {
			return
		}
		const expiresAt = new Date(now.getTime() + FIRM_CLIENT_INVITE_TTL_MS)
		const { token, tokenHash } = newFirmClientInviteToken()
		if (openInvite) {
			const refreshed = await db
				.update(firmClientInvites)
				.set({
					tokenHash,
					expiresAt,
					invitedByEnpUserId: openInvite.invitedByEnpUserId ?? args.invitedByEnpUserId,
					updatedAt: now,
				})
				.where(
					and(
						eq(firmClientInvites.id, openInvite.id),
						eq(firmClientInvites.source, "qr"),
						isNull(firmClientInvites.acceptedAt),
						isNull(firmClientInvites.revokedAt)
					)
				)
				.returning({ id: firmClientInvites.id })
			if (refreshed.length === 0) throw new ConflictException(QR_JOIN_RACE_MESSAGE)
		} else {
			try {
				await db.insert(firmClientInvites).values({
					subOrgId: args.subOrgId,
					email: args.email,
					tokenHash,
					expiresAt,
					invitedByEnpUserId: args.invitedByEnpUserId,
					source: "qr",
					createdAt: now,
					updatedAt: now,
				})
			} catch (error) {
				// Two submits for the same firm + email raced the pending-invite unique index.
				if (isUniqueViolation(error)) throw new ConflictException(QR_JOIN_RACE_MESSAGE)
				throw error
			}
		}
		await this.sendInviteEmail({
			email: args.email,
			name: args.name || args.email,
			orgName: args.orgName,
			token,
		})
	}

	private async replaceExpiredInviteWithQr(
		expiredInviteId: string,
		args: {
			subOrgId: string
			orgName: string
			email: string
			name: string
			invitedByEnpUserId: string | null
		},
		now: Date
	): Promise<void> {
		const { token, tokenHash } = newFirmClientInviteToken()
		await db
			.transaction(async tx => {
				const [expired] = await tx
					.update(firmClientInvites)
					.set({ revokedAt: now, updatedAt: now })
					.where(
						and(
							eq(firmClientInvites.id, expiredInviteId),
							isNull(firmClientInvites.acceptedAt),
							isNull(firmClientInvites.revokedAt),
							lte(firmClientInvites.expiresAt, now)
						)
					)
					.returning({ id: firmClientInvites.id })
				if (!expired) throw new ConflictException(QR_JOIN_RACE_MESSAGE)
				await tx.insert(firmClientInvites).values({
					subOrgId: args.subOrgId,
					email: args.email,
					tokenHash,
					expiresAt: new Date(now.getTime() + FIRM_CLIENT_INVITE_TTL_MS),
					invitedByEnpUserId: args.invitedByEnpUserId,
					source: "qr",
					createdAt: now,
					updatedAt: now,
				})
			})
			.catch((error: unknown) => {
				if (isUniqueViolation(error)) throw new ConflictException(QR_JOIN_RACE_MESSAGE)
				throw error
			})
		await this.sendInviteEmail({
			email: args.email,
			name: args.name || args.email,
			orgName: args.orgName,
			token,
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
			.where(
				and(
					eq(firmClientInvites.tokenHash, tokenHash),
					isNull(firmClientInvites.acceptedAt),
					isNull(firmClientInvites.revokedAt)
				)
			)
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

	private async userDisplayNames(userIds: string[]): Promise<Map<string, string>> {
		const names = new Map<string, string>()
		if (userIds.length === 0) return names
		const rows = await db
			.select({ id: users.id, name: users.name })
			.from(users)
			.where(inArray(users.id, userIds))
		for (const row of rows) {
			const name = row.name?.trim()
			if (name) names.set(row.id, name)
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
