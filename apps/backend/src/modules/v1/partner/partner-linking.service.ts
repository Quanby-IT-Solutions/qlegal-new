import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, eq, isNull, lt, ne, or, sql } from "drizzle-orm"

import {
	PartnerLinkConfirmedSchema,
	type PartnerConnection,
	type PartnerLinkConfirm,
	type PartnerLinkCreate,
} from "@repo/contracts"
import {
	clientProfiles,
	enpProfiles,
	integrationApiKeys,
	integrationLinkEvents,
	integrationLinkRequests,
	integrationUserLinks,
	sessions,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import {
	decryptEnvelopeString,
	encryptEnvelopeString,
	isValidEnvelopeEncryptionKey,
} from "@/common/security/envelope-encryption"
import { env, notarioPhAppUrl } from "@/config/env.config"
import { qlegalRoleFromProfiles } from "@/modules/v1/auth-profile/lib/effective-app-role"
import {
	generatePartnerUserToken,
	hashPartnerSecret,
	integrationApiKeyPrefix,
} from "@/modules/v1/external-api/lib/integration-api-key"

import {
	generateLinkCode,
	LINK_CODE_TTL_MS,
	LINK_MAX_ATTEMPTS,
	LINK_RECOVERY_TTL_MS,
	LINK_REQUEST_TTL_MS,
	linkDigest,
	matchesLinkDigest,
} from "./lib/partner-linking"

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type LinkRequest = typeof integrationLinkRequests.$inferSelect
type Connection = typeof integrationUserLinks.$inferSelect

function unavailable(): never {
	throw new ORPCError("LINK_UNAVAILABLE", {
		status: 404,
		message: "Connection request unavailable",
	})
}
function conflict(): never {
	throw new ORPCError("LINK_CONFLICT", {
		status: 409,
		message: "Disconnect the existing connection before reconnecting",
	})
}
function invalidCode(): never {
	throw new ORPCError("LINK_CODE_INVALID", {
		status: 400,
		message: "Invalid or expired linking code",
	})
}

@Injectable()
export class PartnerLinkingService {
	constructor(private readonly rateLimit: SlidingWindowRateLimitService) {}

	private secret(): string {
		if (!isValidEnvelopeEncryptionKey(env.DATA_ENCRYPTION_KEY))
			throw new ORPCError("SERVICE_UNAVAILABLE", { message: "Account linking is not configured" })
		return env.DATA_ENCRYPTION_KEY!
	}

	private async rate(key: string, limit = 20) {
		await this.rateLimit.check(`partner-link:${key}`, {
			limit,
			windowMs: 60_000,
			failClosed: true,
			message: "Too many linking requests. Try again shortly.",
		})
	}

	private async partner(tx: Tx, apiKeyId: string) {
		const [key] = await tx
			.select()
			.from(integrationApiKeys)
			.where(eq(integrationApiKeys.id, apiKeyId))
			.for("share")
		if (
			!key ||
			key.revokedAt ||
			(key.expiresAt && key.expiresAt <= new Date()) ||
			!key.scopes.includes("notarization")
		)
			unavailable()
		return key
	}

	private async linkableAccount(tx: Tx, userId: string) {
		const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("share")
		if (!user || user.deletedAt) return null
		const [client] = await tx.select().from(clientProfiles).where(eq(clientProfiles.userId, userId))
		const [enp] = await tx.select().from(enpProfiles).where(eq(enpProfiles.userId, userId))
		const role = qlegalRoleFromProfiles(user.platformRole, enp, client)
		if (role !== "client" && role !== "enp" && role !== "secretary") return null
		return { id: user.id, name: user.name, email: user.email }
	}

	private requestView(row: LinkRequest) {
		return {
			id: row.id,
			status:
				["pending", "approved"].includes(row.status) && row.expiresAt <= new Date()
					? ("expired" as const)
					: row.status,
			consentUrl: `${notarioPhAppUrl()}/connect/dms/${row.id}`,
			expiresAt: row.expiresAt.toISOString(),
			connectionId: row.connectionId,
		}
	}

	private async event(
		tx: Tx,
		row: LinkRequest,
		event: string,
		actorId: string,
		connectionId?: string
	) {
		await tx.insert(integrationLinkEvents).values({
			apiKeyId: row.apiKeyId,
			requestId: row.id,
			connectionId: connectionId ?? row.connectionId,
			event,
			actorId,
		})
	}

	async create(apiKeyId: string, input: PartnerLinkCreate, ip: string) {
		const secret = this.secret()
		await this.rate(`ip:${linkDigest(secret, "ip", ip)}`)
		await this.rate(`partner:${apiKeyId}`)
		await this.rate(
			`external:${linkDigest(secret, apiKeyId, JSON.stringify([input.externalOrganizationId, input.externalUserId]))}`,
			5
		)
		await this.rate(`email:${linkDigest(secret, "email", input.nphEmail)}`, 5)
		const inputHash = linkDigest(secret, "input", JSON.stringify(input))
		return db.transaction(async tx => {
			await this.partner(tx, apiKeyId)
			await tx.execute(
				sql`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["link-request", apiKeyId, input.idempotencyKey])}, 0))`
			)
			const [existing] = await tx
				.select()
				.from(integrationLinkRequests)
				.where(
					and(
						eq(integrationLinkRequests.apiKeyId, apiKeyId),
						eq(integrationLinkRequests.idempotencyKey, input.idempotencyKey)
					)
				)
			if (existing) {
				if (existing.inputHash !== inputHash)
					throw new ORPCError("LINK_IDEMPOTENCY_CONFLICT", {
						status: 409,
						message: "Idempotency key was already used with different input",
					})
				return this.requestView(existing)
			}
			const candidates = await tx
				.select({ id: users.id })
				.from(users)
				.where(sql`lower(${users.email}) = ${input.nphEmail}`)
				.limit(2)
			const user = candidates.length === 1 ? await this.linkableAccount(tx, candidates[0]!.id) : null
			const [row] = await tx
				.insert(integrationLinkRequests)
				.values({
					apiKeyId,
					externalOrganizationId: input.externalOrganizationId,
					externalUserId: input.externalUserId,
					externalUserName: input.externalUserName,
					externalUserEmail: input.externalUserEmail,
					externalActorId: input.externalActorId,
					targetUserId: user?.id ?? null,
					idempotencyKey: input.idempotencyKey,
					inputHash,
					expiresAt: new Date(Date.now() + LINK_REQUEST_TTL_MS),
				})
				.returning()
			await this.event(tx, row!, "requested", input.externalActorId)
			return this.requestView(row!)
		})
	}

	async getRequest(apiKeyId: string, id: string) {
		return db.transaction(async tx => {
			await this.partner(tx, apiKeyId)
			const [row] = await tx
				.select()
				.from(integrationLinkRequests)
				.where(
					and(eq(integrationLinkRequests.id, id), eq(integrationLinkRequests.apiKeyId, apiKeyId))
				)
			if (!row) unavailable()
			return this.requestView(row)
		})
	}

	private async ownerRequest(tx: Tx, userId: string, id: string) {
		const [row] = await tx
			.select()
			.from(integrationLinkRequests)
			.where(
				and(eq(integrationLinkRequests.id, id), eq(integrationLinkRequests.targetUserId, userId))
			)
			.for("update")
		if (!row) unavailable()
		const key = await this.partner(tx, row.apiKeyId)
		const user = await this.linkableAccount(tx, userId)
		if (!user) unavailable()
		return { row, key, user }
	}

	async consent(userId: string, id: string) {
		await this.rate(`owner:${userId}`, 60)
		return db.transaction(async tx => {
			const { row, key, user } = await this.ownerRequest(tx, userId, id)
			return {
				...this.requestView(row),
				partnerName: key.name,
				externalOrganizationId: row.externalOrganizationId,
				externalUserId: row.externalUserId,
				externalUserName: row.externalUserName,
				externalUserEmail: row.externalUserEmail,
				nphUser: user,
				capabilities: ["connection:read" as const],
			}
		})
	}

	async approve(userId: string, id: string) {
		const secret = this.secret()
		await this.rate(`approve:${userId}`, 5)
		return db.transaction(async tx => {
			const { row } = await this.ownerRequest(tx, userId, id)
			if (
				row.expiresAt <= new Date() ||
				!["pending", "approved"].includes(row.status) ||
				row.attempts >= LINK_MAX_ATTEMPTS
			)
				unavailable()
			await this.lockAndCheckMapping(tx, row)
			const code = generateLinkCode()
			const expiresAt = new Date(Math.min(Date.now() + LINK_CODE_TTL_MS, row.expiresAt.getTime()))
			await tx
				.update(integrationLinkRequests)
				.set({
					status: "approved",
					codeHash: linkDigest(secret, row.id, code),
					codeExpiresAt: expiresAt,
					approvedAt: new Date(),
				})
				.where(eq(integrationLinkRequests.id, id))
			await this.event(tx, row, "approved", userId)
			return { code, expiresAt: expiresAt.toISOString() }
		})
	}

	async reject(userId: string, id: string) {
		await this.rate(`reject:${userId}`)
		return db.transaction(async tx => {
			const { row } = await this.ownerRequest(tx, userId, id)
			if (row.status === "confirmed") conflict()
			if (row.status !== "rejected") {
				await tx
					.update(integrationLinkRequests)
					.set({ status: "rejected", codeHash: null, codeExpiresAt: null })
					.where(eq(integrationLinkRequests.id, id))
				await this.event(tx, row, "rejected", userId)
			}
			return { ok: true as const }
		})
	}

	private async lockAndCheckMapping(tx: Tx, row: LinkRequest) {
		// Same user lock as the legacy issuer prevents cross-flow token replacement races.
		await tx.execute(
			sql`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["partner-user", row.apiKeyId, row.targetUserId])}, 0))`
		)
		await tx.execute(
			sql`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["partner-external", row.apiKeyId, row.externalOrganizationId, row.externalUserId])}, 0))`
		)
		const [existing] = await tx
			.select({ id: integrationUserLinks.id })
			.from(integrationUserLinks)
			.where(
				and(
					eq(integrationUserLinks.apiKeyId, row.apiKeyId),
					isNull(integrationUserLinks.revokedAt),
					or(
						and(
							eq(integrationUserLinks.userId, row.targetUserId!),
							ne(integrationUserLinks.source, "link_code")
						),
						and(
							eq(integrationUserLinks.externalOrganizationId, row.externalOrganizationId),
							or(
								eq(integrationUserLinks.externalUserId, row.externalUserId),
								eq(integrationUserLinks.userId, row.targetUserId!)
							)
						)
					)
				)
			)
			.limit(1)
		if (existing) conflict()
	}

	async confirm(apiKeyId: string, input: PartnerLinkConfirm, ip: string) {
		const secret = this.secret()
		await this.rate(`confirm-ip:${linkDigest(secret, "ip", ip)}`, 30)
		await this.rate(`confirm:${apiKeyId}:${input.id}`, 10)
		const result = await db.transaction(async tx => {
			const [row] = await tx
				.select()
				.from(integrationLinkRequests)
				.where(
					and(
						eq(integrationLinkRequests.id, input.id),
						eq(integrationLinkRequests.apiKeyId, apiKeyId)
					)
				)
				.for("update")
			if (!row) unavailable()
			await this.partner(tx, apiKeyId)
			const digest = linkDigest(secret, row.id, input.code)
			if (row.status === "confirmed") {
				if (row.confirmationKey !== input.idempotencyKey) return null
				if (!row.responseEncrypted || !row.responseExpiresAt || row.responseExpiresAt <= new Date())
					throw new ORPCError("LINK_RECOVERY_EXPIRED", {
						status: 409,
						message: "Credential recovery expired; disconnect and reconnect",
					})
				if (!matchesLinkDigest(row.confirmationCodeHash, digest)) return null
				const connection = await this.connection(tx, apiKeyId, row.connectionId!)
				if (connection.status !== "connected") unavailable()
				return {
					...PartnerLinkConfirmedSchema.parse(
						JSON.parse(decryptEnvelopeString(row.responseEncrypted, secret))
					),
					connection,
				}
			}
			if (
				row.expiresAt <= new Date() ||
				row.status !== "approved" ||
				row.attempts >= LINK_MAX_ATTEMPTS
			)
				return null
			if (
				!row.codeExpiresAt ||
				row.codeExpiresAt <= new Date() ||
				!matchesLinkDigest(row.codeHash, digest)
			) {
				const attempts = row.attempts + 1
				await tx
					.update(integrationLinkRequests)
					.set({
						attempts,
						...(attempts >= LINK_MAX_ATTEMPTS ? { status: "locked" as const, codeHash: null } : {}),
					})
					.where(eq(integrationLinkRequests.id, row.id))
				await this.event(tx, row, "confirmation_failed", row.externalActorId)
				return null // Commit failed-attempt counter before returning the error.
			}
			if (!row.targetUserId || !(await this.linkableAccount(tx, row.targetUserId))) unavailable()
			await this.lockAndCheckMapping(tx, row)
			const userToken = generatePartnerUserToken()
			const [link] = await tx
				.insert(integrationUserLinks)
				.values({
					apiKeyId,
					userId: row.targetUserId,
					source: "link_code",
					accessMode: "connection_only",
					documentUploadAllowed: false,
					tokenHash: hashPartnerSecret(userToken),
					tokenPrefix: integrationApiKeyPrefix(userToken),
					externalOrganizationId: row.externalOrganizationId,
					externalUserId: row.externalUserId,
					externalUserName: row.externalUserName,
					externalUserEmail: row.externalUserEmail,
					linkedByExternalActorId: row.externalActorId,
				})
				.returning()
			const connection = await this.connection(tx, apiKeyId, link!.id)
			const responseExpiresAt = new Date(Date.now() + LINK_RECOVERY_TTL_MS)
			const response = { connection, userToken, recoveryExpiresAt: responseExpiresAt.toISOString() }
			await tx
				.update(integrationLinkRequests)
				.set({
					status: "confirmed",
					confirmedAt: new Date(),
					codeHash: null,
					connectionId: link!.id,
					confirmationKey: input.idempotencyKey,
					confirmationCodeHash: digest,
					responseEncrypted: encryptEnvelopeString(JSON.stringify(response), secret),
					responseExpiresAt,
				})
				.where(eq(integrationLinkRequests.id, row.id))
			await this.event(tx, row, "confirmed", row.externalActorId, link!.id)
			return response
		})
		if (!result) invalidCode()
		return result
	}

	private async connection(tx: Tx, apiKeyId: string, id: string): Promise<PartnerConnection> {
		const key = await this.partner(tx, apiKeyId)
		const [link] = await tx
			.select()
			.from(integrationUserLinks)
			.where(
				and(
					eq(integrationUserLinks.id, id),
					eq(integrationUserLinks.apiKeyId, apiKeyId),
					eq(integrationUserLinks.source, "link_code")
				)
			)
			.for("share")
		if (!link) unavailable()
		const [user] = await tx.select().from(users).where(eq(users.id, link.userId))
		if (!user) unavailable()
		const active = await this.linkableAccount(tx, link.userId)
		return {
			id: link.id,
			partnerName: key.name,
			externalOrganizationId: link.externalOrganizationId!,
			externalUserId: link.externalUserId!,
			externalUserName: link.externalUserName!,
			externalUserEmail: link.externalUserEmail!,
			nphUser: { id: user.id, name: user.name, email: user.email },
			status: link.revokedAt ? "revoked" : active ? "connected" : "unavailable",
			linkedAt: link.createdAt.toISOString(),
			revokedAt: link.revokedAt?.toISOString() ?? null,
			capabilities: link.documentUploadAllowed
				? ["connection:read", "documents:stage"]
				: ["connection:read"],
		}
	}

	async ownerConnection(userId: string, id: string) {
		return db.transaction(async tx => {
			const [link] = await tx
				.select()
				.from(integrationUserLinks)
				.where(
					and(
						eq(integrationUserLinks.id, id),
						eq(integrationUserLinks.userId, userId),
						eq(integrationUserLinks.source, "link_code"),
						isNull(integrationUserLinks.revokedAt)
					)
				)
				.limit(1)
			if (!link) unavailable()
			return this.connection(tx, link.apiKeyId, id)
		})
	}
	async documentConsent(userId: string, id: string, enabled: boolean) {
		await this.rate(`document-consent:${userId}`)
		return db.transaction(async tx => {
			const [link] = await tx
				.select()
				.from(integrationUserLinks)
				.where(
					and(
						eq(integrationUserLinks.id, id),
						eq(integrationUserLinks.userId, userId),
						eq(integrationUserLinks.source, "link_code"),
						isNull(integrationUserLinks.revokedAt)
					)
				)
				.for("update")
			if (!link || !(await this.linkableAccount(tx, userId))) unavailable()
			await this.partner(tx, link.apiKeyId)
			await tx
				.update(integrationUserLinks)
				.set({ documentUploadAllowed: enabled, updatedAt: new Date() })
				.where(eq(integrationUserLinks.id, id))
			await tx.insert(integrationLinkEvents).values({
				apiKeyId: link.apiKeyId,
				connectionId: id,
				actorId: userId,
				event: enabled ? "documents:stage:granted" : "documents:stage:revoked",
			})
			return this.connection(tx, link.apiKeyId, id)
		})
	}

	async getConnection(apiKeyId: string, id: string) {
		return db.transaction(tx => this.connection(tx, apiKeyId, id))
	}

	async list(userId: string) {
		return db.transaction(async tx => {
			const [owner] = await tx
				.select()
				.from(users)
				.where(and(eq(users.id, userId), isNull(users.deletedAt)))
				.for("share")
			if (!owner) unavailable()
			const rows = await tx
				.select({ link: integrationUserLinks, key: integrationApiKeys })
				.from(integrationUserLinks)
				.innerJoin(integrationApiKeys, eq(integrationApiKeys.id, integrationUserLinks.apiKeyId))
				.where(
					and(
						eq(integrationUserLinks.userId, userId),
						eq(integrationUserLinks.source, "link_code"),
						isNull(integrationUserLinks.revokedAt)
					)
				)
			const items: PartnerConnection[] = []
			for (const { link, key } of rows) {
				if (
					key.revokedAt ||
					(key.expiresAt && key.expiresAt <= new Date()) ||
					!key.scopes.includes("notarization")
				) {
					const [user] = await tx.select().from(users).where(eq(users.id, userId))
					items.push({
						id: link.id,
						partnerName: key.name,
						externalOrganizationId: link.externalOrganizationId!,
						externalUserId: link.externalUserId!,
						externalUserName: link.externalUserName!,
						externalUserEmail: link.externalUserEmail!,
						nphUser: { id: user!.id, name: user!.name, email: user!.email },
						status: "unavailable",
						linkedAt: link.createdAt.toISOString(),
						revokedAt: null,
						capabilities: ["connection:read"],
					})
				} else items.push(await this.connection(tx, key.id, link.id))
			}
			return { items }
		})
	}

	async revoke(id: string, actor: { apiKeyId: string } | { userId: string }) {
		return db.transaction(async tx => {
			if ("apiKeyId" in actor) await this.partner(tx, actor.apiKeyId)
			else {
				const [owner] = await tx
					.select()
					.from(users)
					.where(and(eq(users.id, actor.userId), isNull(users.deletedAt)))
					.for("share")
				if (!owner) unavailable()
			}
			const [link] = await tx
				.select()
				.from(integrationUserLinks)
				.where(
					and(
						eq(integrationUserLinks.id, id),
						eq(integrationUserLinks.source, "link_code"),
						"apiKeyId" in actor
							? eq(integrationUserLinks.apiKeyId, actor.apiKeyId)
							: eq(integrationUserLinks.userId, actor.userId)
					)
				)
				.for("update")
			if (!link) unavailable()
			await this.revokeRow(
				tx,
				link,
				"apiKeyId" in actor ? `partner:${actor.apiKeyId}` : actor.userId
			)
			return { ok: true as const }
		})
	}

	private async revokeRow(tx: Tx, link: Connection, actorId: string) {
		if (link.revokedAt) return
		await tx
			.update(integrationUserLinks)
			.set({ revokedAt: new Date(), sessionId: null, updatedAt: new Date() })
			.where(eq(integrationUserLinks.id, link.id))
		if (link.sessionId) await tx.delete(sessions).where(eq(sessions.id, link.sessionId))
		await tx
			.insert(integrationLinkEvents)
			.values({ apiKeyId: link.apiKeyId, connectionId: link.id, actorId, event: "revoked" })
	}

	async cleanup() {
		await db
			.update(integrationLinkRequests)
			.set({ responseEncrypted: null, confirmationCodeHash: null })
			.where(lt(integrationLinkRequests.responseExpiresAt, new Date()))
		await db
			.update(integrationLinkRequests)
			.set({ codeHash: null })
			.where(lt(integrationLinkRequests.codeExpiresAt, new Date()))
	}
}
