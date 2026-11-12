import { Injectable, Logger } from "@nestjs/common"
import { createHmac } from "node:crypto"
import { and, arrayContains, eq, isNotNull, isNull, lte, sql } from "drizzle-orm"

import { PartnerWebhookEventEnum, type PartnerWebhookEvent } from "@repo/contracts"
import {
	integrationApiKeys,
	integrationUserLinks,
	integrationWebhookDeliveries,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { decryptEnvelopeString, encryptEnvelopeString } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"
import { INTEGRATION_NOTARIZATION_SCOPE } from "@/modules/v1/external-api/lib/integration-api-key"

import type { PartnerWebhookSink } from "./partner-webhook-sink"

const MAX_ATTEMPTS = 8
const BASE_BACKOFF_MS = 30_000
const MAX_BACKOFF_MS = 6 * 60 * 60 * 1000
const REQUEST_TIMEOUT_MS = 10_000
const CLAIM_LEASE_MS = 5 * 60 * 1000
const MAX_ERROR_LENGTH = 500

/** `t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>` */
export function signPartnerWebhookPayload(
	secret: string,
	body: string,
	timestampSeconds: number
): string {
	const signature = createHmac("sha256", secret).update(`${timestampSeconds}.${body}`).digest("hex")
	return `t=${timestampSeconds},v1=${signature}`
}

/** Socket event (`document-review:updated`) → partner event (`document-review.updated`), or null. */
export function toPartnerWebhookEvent(socketEvent: string): PartnerWebhookEvent | null {
	const parsed = PartnerWebhookEventEnum.safeParse(socketEvent.replace(":", "."))
	if (!parsed.success) return null
	return NON_SOCKET_EVENTS.has(parsed.data) ? null : parsed.data
}

const NON_SOCKET_EVENTS = new Set<PartnerWebhookEvent>([
	"partner.ping",
	"user.registered",
	"user.identity-updated",
])

export function nextBackoffMs(attempts: number): number {
	return Math.min(BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1), MAX_BACKOFF_MS)
}

@Injectable()
export class PartnerWebhooksService implements PartnerWebhookSink {
	private readonly logger = new Logger(PartnerWebhooksService.name)

	/** Fan out a user-scoped realtime event to every partner linked to that user. Never throws. */
	enqueueUserEvent(userId: string, socketEvent: string, data: unknown): void {
		const event = toPartnerWebhookEvent(socketEvent)
		if (!event) return
		void this.enqueueForLinkedPartners(userId, event, data).catch(error => {
			this.logger.warn(
				`Failed to enqueue partner webhook ${event} for user ${userId}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		})
	}

	/**
	 * Queue one event for one partner. `secretFields` (e.g. `userToken`) are stored
	 * envelope-encrypted and merged into `data` only when the request is sent.
	 */
	async enqueueForPartner(params: {
		apiKeyId: string
		userId: string | null
		event: PartnerWebhookEvent
		payload: Record<string, unknown>
		secretFields?: Record<string, string>
	}): Promise<string> {
		const [row] = await db
			.insert(integrationWebhookDeliveries)
			.values({
				apiKeyId: params.apiKeyId,
				userId: params.userId,
				event: params.event,
				payload: params.payload,
				payloadSecretEncrypted: params.secretFields
					? encryptEnvelopeString(JSON.stringify(params.secretFields), env.DATA_ENCRYPTION_KEY)
					: null,
			})
			.returning({ id: integrationWebhookDeliveries.id })
		if (!row) throw new Error(`Failed to enqueue ${params.event} webhook`)
		void this.deliver(row.id)
		return row.id
	}

	async enqueueTest(apiKeyId: string): Promise<string> {
		const [row] = await db
			.insert(integrationWebhookDeliveries)
			.values({
				apiKeyId,
				userId: null,
				event: "partner.ping",
				payload: { message: "Webhook test from QLegal" },
			})
			.returning({ id: integrationWebhookDeliveries.id })
		if (!row) throw new Error("Failed to enqueue test webhook")
		void this.deliver(row.id)
		return row.id
	}

	/** Retry pass used by the cron; claims due rows with a lease so instances do not double-send. */
	async processDue(limit = 50): Promise<number> {
		const due = await db
			.select({ id: integrationWebhookDeliveries.id })
			.from(integrationWebhookDeliveries)
			.where(
				and(
					eq(integrationWebhookDeliveries.status, "pending"),
					lte(integrationWebhookDeliveries.nextAttemptAt, sql`now()`)
				)
			)
			.orderBy(integrationWebhookDeliveries.nextAttemptAt)
			.limit(limit)

		let processed = 0
		for (const { id } of due) {
			if (await this.deliver(id)) processed += 1
		}
		return processed
	}

	private async enqueueForLinkedPartners(
		userId: string,
		event: PartnerWebhookEvent,
		data: unknown
	) {
		const now = new Date()
		const targets = await db
			.select({ apiKeyId: integrationApiKeys.id })
			.from(integrationUserLinks)
			.innerJoin(integrationApiKeys, eq(integrationApiKeys.id, integrationUserLinks.apiKeyId))
			.where(
				and(
					eq(integrationUserLinks.userId, userId),
					isNull(integrationUserLinks.revokedAt),
					eq(integrationUserLinks.accessMode, "notarization"),
					isNull(integrationApiKeys.revokedAt),
					isNotNull(integrationApiKeys.webhookUrl),
					arrayContains(integrationApiKeys.scopes, [INTEGRATION_NOTARIZATION_SCOPE]),
					sql`(${integrationApiKeys.expiresAt} is null or ${integrationApiKeys.expiresAt} > ${now})`
				)
			)
		if (targets.length === 0) return

		const payload =
			data && typeof data === "object" && !Array.isArray(data)
				? (data as Record<string, unknown>)
				: { value: data ?? null }

		const rows = await db
			.insert(integrationWebhookDeliveries)
			.values(targets.map(target => ({ apiKeyId: target.apiKeyId, userId, event, payload })))
			.returning({ id: integrationWebhookDeliveries.id })

		for (const row of rows) void this.deliver(row.id)
	}

	/** Claims and sends one delivery. Returns false when another worker already holds it. */
	private async deliver(deliveryId: string): Promise<boolean> {
		const now = new Date()
		const [claimed] = await db
			.update(integrationWebhookDeliveries)
			.set({
				nextAttemptAt: new Date(now.getTime() + CLAIM_LEASE_MS),
				attempts: sql`${integrationWebhookDeliveries.attempts} + 1`,
				updatedAt: now,
			})
			.where(
				and(
					eq(integrationWebhookDeliveries.id, deliveryId),
					eq(integrationWebhookDeliveries.status, "pending"),
					lte(integrationWebhookDeliveries.nextAttemptAt, sql`now()`)
				)
			)
			.returning()
			.catch(() => [])
		if (!claimed) return false

		const [key] = await db
			.select({
				webhookUrl: integrationApiKeys.webhookUrl,
				webhookSecretEncrypted: integrationApiKeys.webhookSecretEncrypted,
				revokedAt: integrationApiKeys.revokedAt,
			})
			.from(integrationApiKeys)
			.where(eq(integrationApiKeys.id, claimed.apiKeyId))
			.limit(1)

		if (!key || key.revokedAt || !key.webhookUrl || !key.webhookSecretEncrypted) {
			await this.finish(deliveryId, {
				status: "failed",
				lastError: "Webhook not configured or API key revoked",
			})
			return true
		}

		let statusCode: number | null = null
		let error: string | null = null
		try {
			const secretFields = claimed.payloadSecretEncrypted
				? (JSON.parse(
						decryptEnvelopeString(claimed.payloadSecretEncrypted, env.DATA_ENCRYPTION_KEY)
					) as Record<string, string>)
				: {}
			const body = JSON.stringify({
				id: claimed.id,
				event: claimed.event,
				createdAt: claimed.createdAt.toISOString(),
				userId: claimed.userId,
				data: { ...claimed.payload, ...secretFields },
			})
			const secret = decryptEnvelopeString(key.webhookSecretEncrypted, env.DATA_ENCRYPTION_KEY)
			const response = await fetch(key.webhookUrl, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"user-agent": "QLegal-Webhooks/1.0",
					"x-qlegal-event": claimed.event,
					"x-qlegal-delivery": claimed.id,
					"x-qlegal-signature": signPartnerWebhookPayload(
						secret,
						body,
						Math.floor(Date.now() / 1000)
					),
				},
				body,
				redirect: "manual",
				signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
			})
			statusCode = response.status
			if (!response.ok) error = `HTTP ${response.status}`
		} catch (err) {
			error = err instanceof Error ? err.message : String(err)
		}

		if (!error) {
			await this.finish(deliveryId, {
				status: "succeeded",
				lastStatusCode: statusCode,
				lastError: null,
				payloadSecretEncrypted: null,
				deliveredAt: new Date(),
			})
			return true
		}

		const exhausted = claimed.attempts >= MAX_ATTEMPTS
		await this.finish(deliveryId, {
			status: exhausted ? "failed" : "pending",
			lastStatusCode: statusCode,
			lastError: error.slice(0, MAX_ERROR_LENGTH),
			nextAttemptAt: new Date(Date.now() + nextBackoffMs(claimed.attempts)),
		})
		return true
	}

	private async finish(
		deliveryId: string,
		patch: Partial<typeof integrationWebhookDeliveries.$inferInsert>
	) {
		await db
			.update(integrationWebhookDeliveries)
			.set({ ...patch, updatedAt: new Date() })
			.where(eq(integrationWebhookDeliveries.id, deliveryId))
			.catch(error => {
				this.logger.warn(
					`Failed to record webhook delivery ${deliveryId}: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			})
	}
}
