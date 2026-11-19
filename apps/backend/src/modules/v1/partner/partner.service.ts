import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	Logger,
	NotFoundException,
	UnauthorizedException,
} from "@nestjs/common"
import { and, count, desc, eq, gt, isNotNull, isNull, or, sql } from "drizzle-orm"

import type {
	PartnerConnectApproveInput,
	PartnerConnectApproveResult,
	PartnerConnectAuthorizeInput,
	PartnerConnectAuthorizeResult,
	PartnerConnectLink,
	PartnerExchangeCodeInput,
	PartnerExchangeCodeResult,
	PartnerLinkedUser,
	PartnerListUsersResult,
	PartnerListWebhookDeliveriesInput,
	PartnerWebhookDelivery,
} from "@repo/contracts"
import {
	clientProfiles,
	enpProfiles,
	integrationApiKeys,
	integrationAuthorizationCodes,
	integrationUserLinks,
	integrationWebhookDeliveries,
	sessions,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { qlegalRoleFromProfiles } from "@/modules/v1/auth-profile/lib/effective-app-role"
import { resolveDailyLivenessProfileFields } from "@/modules/v1/auth-profile/lib/resolve-daily-liveness-profile-fields"
import {
	generatePartnerAuthCode,
	generatePartnerUserToken,
	hashPartnerSecret,
	INTEGRATION_NOTARIZATION_SCOPE,
	integrationApiKeyPrefix,
} from "@/modules/v1/external-api/lib/integration-api-key"
import { PartnerWebhooksService } from "@/modules/v1/partner-webhooks/partner-webhooks.service"

const AUTH_CODE_TTL_MS = 10 * 60 * 1000

type IdentityStatus = PartnerLinkedUser["identityStatus"]
type LinkRow = typeof integrationUserLinks.$inferSelect

function mapIdentityStatus(
	dbStatus: "unverified" | "pending" | "verified" | "failed"
): IdentityStatus {
	return dbStatus === "failed" ? "rejected" : dbStatus
}

/** Same precedence as `/profile/me`: ENP profile once onboarded, else client profile. */
function resolveRoleAndIdentity(
	platformRole: (typeof users.$inferSelect)["platformRole"],
	enp: typeof enpProfiles.$inferSelect | undefined,
	client: typeof clientProfiles.$inferSelect | undefined
) {
	const appRole = qlegalRoleFromProfiles(platformRole, enp, client)
	// T-008: the partner API has no Operations Admin value; a staff account is not a partner user.
	const role = appRole === "maxwell" ? ("none" as const) : appRole
	const profile = role === "enp" && enp ? enp : (client ?? null)
	const identityStatus: IdentityStatus = profile
		? mapIdentityStatus(profile.identityStatus)
		: "unverified"
	return { role, identityStatus, profile }
}

function isoOrNull(value: Date | null | undefined): string | null {
	return value ? value.toISOString() : null
}

@Injectable()
export class PartnerService {
	private readonly logger = new Logger(PartnerService.name)

	constructor(private readonly webhooks: PartnerWebhooksService) {}

	// ── Consent (signed-in QLegal user) ──────────────────────────────────────

	async authorize(
		userId: string,
		input: PartnerConnectAuthorizeInput
	): Promise<PartnerConnectAuthorizeResult> {
		const key = await this.requireConnectableKey(input.clientId, input.redirectUri)
		const [user, existingLink] = await Promise.all([
			this.buildLinkedUserFields(userId),
			this.findActiveLink(key.id, userId),
		])
		return {
			clientId: key.id,
			partnerName: key.name,
			redirectUri: input.redirectUri,
			alreadyLinked: Boolean(existingLink),
			user: { email: user.email, name: user.name, identityStatus: user.identityStatus },
		}
	}

	async approve(
		userId: string,
		input: PartnerConnectApproveInput
	): Promise<PartnerConnectApproveResult> {
		const key = await this.requireConnectableKey(input.clientId, input.redirectUri)
		const code = generatePartnerAuthCode()
		const now = new Date()
		await db.insert(integrationAuthorizationCodes).values({
			apiKeyId: key.id,
			userId,
			codeHash: hashPartnerSecret(code),
			redirectUri: input.redirectUri,
			expiresAt: new Date(now.getTime() + AUTH_CODE_TTL_MS),
			createdAt: now,
		})

		const redirect = new URL(input.redirectUri)
		redirect.searchParams.set("code", code)
		if (input.state) redirect.searchParams.set("state", input.state)
		this.logger.log(`User ${userId} approved partner link for key ${key.id}`)
		return { redirectTo: redirect.toString() }
	}

	async listLinksForUser(userId: string): Promise<{ items: PartnerConnectLink[] }> {
		const rows = await db
			.select({
				id: integrationUserLinks.id,
				clientId: integrationApiKeys.id,
				partnerName: integrationApiKeys.name,
				createdAt: integrationUserLinks.createdAt,
				lastUsedAt: integrationUserLinks.lastUsedAt,
			})
			.from(integrationUserLinks)
			.innerJoin(integrationApiKeys, eq(integrationApiKeys.id, integrationUserLinks.apiKeyId))
			.where(
				and(
					eq(integrationUserLinks.userId, userId),
					and(
						isNull(integrationUserLinks.revokedAt),
						eq(integrationUserLinks.accessMode, "notarization")
					)
				)
			)
			.orderBy(desc(integrationUserLinks.createdAt))
		return {
			items: rows.map(row => ({
				id: row.id,
				clientId: row.clientId,
				partnerName: row.partnerName,
				linkedAt: row.createdAt.toISOString(),
				lastUsedAt: isoOrNull(row.lastUsedAt),
			})),
		}
	}

	async revokeLinkForUser(userId: string, linkId: string): Promise<{ ok: true }> {
		const [link] = await db
			.select()
			.from(integrationUserLinks)
			.where(and(eq(integrationUserLinks.id, linkId), eq(integrationUserLinks.userId, userId)))
			.limit(1)
		if (!link || link.source === "link_code") throw new NotFoundException("Connected app not found")
		await this.revokeLink(link)
		return { ok: true }
	}

	// ── Partner (API key) ────────────────────────────────────────────────────

	async exchangeCode(
		apiKeyId: string,
		input: PartnerExchangeCodeInput
	): Promise<PartnerExchangeCodeResult> {
		const now = new Date()
		const [code] = await db
			.update(integrationAuthorizationCodes)
			.set({ usedAt: now })
			.where(
				and(
					eq(integrationAuthorizationCodes.codeHash, hashPartnerSecret(input.code)),
					eq(integrationAuthorizationCodes.apiKeyId, apiKeyId),
					isNull(integrationAuthorizationCodes.usedAt),
					gt(integrationAuthorizationCodes.expiresAt, now)
				)
			)
			.returning()
		if (!code) {
			throw new UnauthorizedException("Invalid, expired, or already used authorization code")
		}
		if (code.redirectUri !== input.redirectUri) {
			throw new UnauthorizedException("redirectUri does not match the authorization request")
		}

		const { userToken, user } = await this.issueLinkToken(apiKeyId, code.userId, "connect")
		return { userToken, user }
	}

	/**
	 * Partner-referred registration: link the signed-in user to the partner (no consent screen)
	 * and push `user.registered` with the user token to the partner webhook.
	 */
	async attributeRegistration(
		userId: string,
		clientId: string
	): Promise<{ partnerName: string; created: boolean }> {
		const key = await this.requireNotarizationKey(clientId)
		if (!key.webhookUrl || !key.hasWebhookSecret) {
			throw new BadRequestException(
				"This partner has no webhook configured, so it cannot receive new accounts"
			)
		}
		if (await this.findActiveLink(key.id, userId)) {
			return { partnerName: key.name, created: false }
		}

		const { userToken, user } = await this.issueLinkToken(key.id, userId, "registration")
		await this.webhooks.enqueueForPartner({
			apiKeyId: key.id,
			userId,
			event: "user.registered",
			payload: { user },
			secretFields: { userToken },
		})
		this.logger.log(`User ${userId} linked to partner key ${key.id} via registration referral`)
		return { partnerName: key.name, created: true }
	}

	async listUsers(
		apiKeyId: string,
		input: { page: number; limit: number }
	): Promise<PartnerListUsersResult> {
		const where = and(
			eq(integrationUserLinks.apiKeyId, apiKeyId),
			and(
				isNull(integrationUserLinks.revokedAt),
				eq(integrationUserLinks.accessMode, "notarization")
			)
		)
		const [links, [totalRow]] = await Promise.all([
			db
				.select()
				.from(integrationUserLinks)
				.where(where)
				.orderBy(desc(integrationUserLinks.createdAt))
				.limit(input.limit)
				.offset(input.page * input.limit),
			db.select({ total: count() }).from(integrationUserLinks).where(where),
		])
		const items = await Promise.all(links.map(link => this.buildLinkedUser(link)))
		return { items, total: Number(totalRow?.total ?? 0), page: input.page, limit: input.limit }
	}

	async getUser(apiKeyId: string, userId: string): Promise<PartnerLinkedUser> {
		const link = await this.findActiveLink(apiKeyId, userId)
		if (!link) throw new NotFoundException("User is not linked to this partner")
		return this.buildLinkedUser(link)
	}

	async unlinkUser(apiKeyId: string, userId: string): Promise<{ ok: true }> {
		const link = await this.findActiveLink(apiKeyId, userId)
		if (!link) throw new NotFoundException("User is not linked to this partner")
		await this.revokeLink(link)
		return { ok: true }
	}

	async listWebhookDeliveries(
		apiKeyId: string,
		input: PartnerListWebhookDeliveriesInput
	): Promise<{ items: PartnerWebhookDelivery[] }> {
		const rows = await db
			.select()
			.from(integrationWebhookDeliveries)
			.where(
				and(
					eq(integrationWebhookDeliveries.apiKeyId, apiKeyId),
					input.status ? eq(integrationWebhookDeliveries.status, input.status) : undefined
				)
			)
			.orderBy(desc(integrationWebhookDeliveries.createdAt))
			.limit(input.limit)
		return {
			items: rows.map(row => ({
				id: row.id,
				event: row.event,
				userId: row.userId,
				status: row.status,
				attempts: row.attempts,
				lastStatusCode: row.lastStatusCode,
				lastError: row.lastError,
				nextAttemptAt: row.nextAttemptAt.toISOString(),
				deliveredAt: isoOrNull(row.deliveredAt),
				createdAt: row.createdAt.toISOString(),
			})),
		}
	}

	async testWebhook(apiKeyId: string): Promise<{ deliveryId: string }> {
		const [key] = await db
			.select({
				webhookUrl: integrationApiKeys.webhookUrl,
				webhookSecretEncrypted: integrationApiKeys.webhookSecretEncrypted,
			})
			.from(integrationApiKeys)
			.where(eq(integrationApiKeys.id, apiKeyId))
			.limit(1)
		if (!key?.webhookUrl || !key.webhookSecretEncrypted) {
			throw new BadRequestException(
				"No webhook URL configured for this API key. Ask a QLegal admin to set one."
			)
		}
		return { deliveryId: await this.webhooks.enqueueTest(apiKeyId) }
	}

	/**
	 * Push `user.identity-updated` for linked users whose KYC status changed since the last push.
	 * Polling keeps this independent of the many code paths that write identity status.
	 */
	async syncIdentityChanges(pageSize = 500): Promise<number> {
		let pushed = 0
		let cursor: string | null = null
		for (;;) {
			const page = await this.loadIdentitySyncPage(cursor, pageSize)
			for (const row of page) pushed += await this.pushIdentityChangeIfNeeded(row)
			if (page.length < pageSize) return pushed
			cursor = page[page.length - 1]!.link.id
		}
	}

	private async loadIdentitySyncPage(cursor: string | null, pageSize: number) {
		const now = new Date()
		return db
			.select({
				link: integrationUserLinks,
				platformRole: users.platformRole,
				enp: enpProfiles,
				client: clientProfiles,
			})
			.from(integrationUserLinks)
			.innerJoin(integrationApiKeys, eq(integrationApiKeys.id, integrationUserLinks.apiKeyId))
			.innerJoin(users, eq(users.id, integrationUserLinks.userId))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, integrationUserLinks.userId))
			.leftJoin(clientProfiles, eq(clientProfiles.userId, integrationUserLinks.userId))
			.where(
				and(
					and(
						isNull(integrationUserLinks.revokedAt),
						eq(integrationUserLinks.accessMode, "notarization")
					),
					isNull(integrationApiKeys.revokedAt),
					isNotNull(integrationApiKeys.webhookUrl),
					isNull(users.deletedAt),
					or(isNull(integrationApiKeys.expiresAt), gt(integrationApiKeys.expiresAt, now)),
					cursor ? gt(integrationUserLinks.id, cursor) : undefined
				)
			)
			.orderBy(integrationUserLinks.id)
			.limit(pageSize)
	}

	private async pushIdentityChangeIfNeeded(
		row: Awaited<ReturnType<PartnerService["loadIdentitySyncPage"]>>[number]
	): Promise<number> {
		const { identityStatus } = resolveRoleAndIdentity(
			row.platformRole,
			row.enp ?? undefined,
			row.client ?? undefined
		)
		if (identityStatus === row.link.lastNotifiedIdentityStatus) return 0

		const [claimed] = await db
			.update(integrationUserLinks)
			.set({ lastNotifiedIdentityStatus: identityStatus })
			.where(
				and(
					eq(integrationUserLinks.id, row.link.id),
					row.link.lastNotifiedIdentityStatus === null
						? isNull(integrationUserLinks.lastNotifiedIdentityStatus)
						: eq(
								integrationUserLinks.lastNotifiedIdentityStatus,
								row.link.lastNotifiedIdentityStatus
							)
				)
			)
			.returning({ id: integrationUserLinks.id })
		if (!claimed) return 0

		try {
			const user = await this.buildLinkedUser(row.link)
			await this.webhooks.enqueueForPartner({
				apiKeyId: row.link.apiKeyId,
				userId: row.link.userId,
				event: "user.identity-updated",
				payload: { user, previousIdentityStatus: row.link.lastNotifiedIdentityStatus },
			})
			return 1
		} catch (error) {
			this.logger.warn(
				`Identity sync failed for link ${row.link.id}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
			return 0
		}
	}

	// ── Internals ────────────────────────────────────────────────────────────

	private async requireNotarizationKey(clientId: string) {
		const [key] = await db
			.select({
				id: integrationApiKeys.id,
				name: integrationApiKeys.name,
				scopes: integrationApiKeys.scopes,
				redirectUris: integrationApiKeys.redirectUris,
				webhookUrl: integrationApiKeys.webhookUrl,
				webhookSecretEncrypted: integrationApiKeys.webhookSecretEncrypted,
				revokedAt: integrationApiKeys.revokedAt,
				expiresAt: integrationApiKeys.expiresAt,
			})
			.from(integrationApiKeys)
			.where(eq(integrationApiKeys.id, clientId))
			.limit(1)
		if (
			!key ||
			key.revokedAt ||
			(key.expiresAt && key.expiresAt.getTime() <= Date.now()) ||
			!(key.scopes ?? []).includes(INTEGRATION_NOTARIZATION_SCOPE)
		) {
			throw new NotFoundException("Unknown or inactive partner application")
		}
		const { webhookSecretEncrypted, ...rest } = key
		return { ...rest, hasWebhookSecret: Boolean(webhookSecretEncrypted?.trim()) }
	}

	private async requireConnectableKey(clientId: string, redirectUri: string) {
		const key = await this.requireNotarizationKey(clientId)
		if (!(key.redirectUris ?? []).includes(redirectUri)) {
			throw new ForbiddenException("redirect_uri is not registered for this partner application")
		}
		return key
	}

	/** Create or re-activate the (partner, user) link with a fresh token; old backing session is dropped. */
	private async issueLinkToken(
		apiKeyId: string,
		userId: string,
		source: "connect" | "registration"
	): Promise<{ userToken: string; user: PartnerLinkedUser }> {
		const now = new Date()
		const userToken = generatePartnerUserToken()
		const tokenHash = hashPartnerSecret(userToken)
		const tokenPrefix = integrationApiKeyPrefix(userToken)

		const link = await db.transaction(async tx => {
			await tx.execute(
				sql`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["partner-user", apiKeyId, userId])}, 0))`
			)
			const existing = await tx
				.select()
				.from(integrationUserLinks)
				.where(
					and(eq(integrationUserLinks.apiKeyId, apiKeyId), eq(integrationUserLinks.userId, userId))
				)
			if (existing.some(row => row.source === "link_code" && !row.revokedAt)) {
				throw new ConflictException(
					"Disconnect the DMS account connection before authorizing notarization access"
				)
			}
			const previous = existing.find(row => row.source !== "link_code")
			const [issued] = await tx
				.insert(integrationUserLinks)
				.values({
					apiKeyId,
					userId,
					tokenHash,
					tokenPrefix,
					source,
					createdAt: now,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					target: [integrationUserLinks.apiKeyId, integrationUserLinks.userId],
					targetWhere: sql`${integrationUserLinks.source} <> 'link_code'`,
					set: {
						tokenHash,
						tokenPrefix,
						source,
						sessionId: null,
						revokedAt: null,
						lastUsedAt: null,
						createdAt: now,
						updatedAt: now,
					},
				})
				.returning()
			if (!issued) throw new BadRequestException("Failed to link user")
			if (previous?.sessionId) await tx.delete(sessions).where(eq(sessions.id, previous.sessionId))
			return issued
		})

		const user = await this.buildLinkedUser(link)
		await db
			.update(integrationUserLinks)
			.set({ lastNotifiedIdentityStatus: user.identityStatus })
			.where(eq(integrationUserLinks.id, link.id))
		return { userToken, user }
	}

	private async findActiveLink(apiKeyId: string, userId: string): Promise<LinkRow | undefined> {
		const [link] = await db
			.select()
			.from(integrationUserLinks)
			.where(
				and(
					eq(integrationUserLinks.apiKeyId, apiKeyId),
					eq(integrationUserLinks.userId, userId),
					and(
						isNull(integrationUserLinks.revokedAt),
						eq(integrationUserLinks.accessMode, "notarization")
					)
				)
			)
			.limit(1)
		return link
	}

	private async revokeLink(link: LinkRow) {
		const now = new Date()
		await db
			.update(integrationUserLinks)
			.set({ revokedAt: now, sessionId: null, updatedAt: now })
			.where(eq(integrationUserLinks.id, link.id))
		if (link.sessionId) {
			await db.delete(sessions).where(eq(sessions.id, link.sessionId))
		}
		await db
			.delete(integrationAuthorizationCodes)
			.where(
				and(
					eq(integrationAuthorizationCodes.apiKeyId, link.apiKeyId),
					eq(integrationAuthorizationCodes.userId, link.userId),
					isNull(integrationAuthorizationCodes.usedAt)
				)
			)
	}

	private async buildLinkedUser(link: LinkRow): Promise<PartnerLinkedUser> {
		const fields = await this.buildLinkedUserFields(link.userId)
		return {
			...fields,
			linkedAt: link.createdAt.toISOString(),
			lastUsedAt: isoOrNull(link.lastUsedAt),
		}
	}

	private async buildLinkedUserFields(
		userId: string
	): Promise<Omit<PartnerLinkedUser, "linkedAt" | "lastUsedAt">> {
		const [[user], [enp], [client]] = await Promise.all([
			db
				.select({
					id: users.id,
					email: users.email,
					name: users.name,
					platformRole: users.platformRole,
				})
				.from(users)
				.where(and(eq(users.id, userId), isNull(users.deletedAt)))
				.limit(1),
			db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1),
			db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1),
		])
		if (!user) throw new NotFoundException("User not found")

		const { role, identityStatus, profile } = resolveRoleAndIdentity(user.platformRole, enp, client)
		const liveness = await resolveDailyLivenessProfileFields({ userId, role, identityStatus })

		return {
			userId: user.id,
			email: user.email,
			name: user.name,
			role,
			identityStatus,
			identityVerifiedAt: isoOrNull(profile?.identityVerifiedAt),
			identityLastExpiredAt: isoOrNull(profile?.identityLastExpiredAt),
			dailyLivenessValidForDate: liveness.dailyLivenessValidForDate,
			dailyLivenessComplete: liveness.dailyLivenessComplete,
		}
	}
}
