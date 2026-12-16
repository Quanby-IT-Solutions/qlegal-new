import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, eq, inArray } from "drizzle-orm"
import * as webpush from "web-push"

import type { PushSubscriptionInput } from "@repo/contracts"
import { pushSubscriptions } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

/** What the service worker shows for a QChat message (see apps/web/public/sw-notifications.js). */
export type ChatPushPayload = {
	title: string
	body: string
	/** Path the notification opens, e.g. `/qchat?conversation=…`. */
	url: string
	/** Same tag as the in-page pop-up, so the two replace each other instead of stacking. */
	tag: string
	conversationId: string
}

const PREVIEW_MAX_LENGTH = 120
/** A message push is only useful for a day. */
const PUSH_TTL_SECONDS = 24 * 60 * 60

/**
 * Hosts of the browser push services (Chrome/Edge/Android via FCM, Firefox, Windows, Safari).
 * Endpoints elsewhere are refused so the backend never POSTs to an arbitrary URL (SSRF).
 */
const ALLOWED_PUSH_HOST_SUFFIXES = [
	"fcm.googleapis.com",
	"android.googleapis.com",
	"push.services.mozilla.com",
	"notify.windows.com",
	"push.apple.com",
]

type VapidConfig = { subject: string; publicKey: string; privateKey: string }

function vapidConfig(): VapidConfig | null {
	const subject = env.VAPID_SUBJECT?.trim()
	const publicKey = env.VAPID_PUBLIC_KEY?.trim()
	const privateKey = env.VAPID_PRIVATE_KEY?.trim()
	if (!subject || !publicKey || !privateKey) return null
	return { subject, publicKey, privateKey }
}

/** Web Push is on only when all three VAPID variables are set. */
export function pushConfigured(): boolean {
	return vapidConfig() !== null
}

export function isAllowedPushEndpoint(endpoint: string): boolean {
	let url: URL
	try {
		url = new URL(endpoint)
	} catch {
		return false
	}
	if (url.protocol !== "https:") return false
	const host = url.hostname.toLowerCase()
	return ALLOWED_PUSH_HOST_SUFFIXES.some(suffix => host === suffix || host.endsWith(`.${suffix}`))
}

export function truncatePushPreview(text: string, max = PREVIEW_MAX_LENGTH): string {
	const clean = text.replace(/\s+/g, " ").trim()
	if (clean.length <= max) return clean
	return `${clean.slice(0, max - 1).trimEnd()}…`
}

function pushStatusCode(error: unknown): number | undefined {
	if (!error || typeof error !== "object") return undefined
	const status = (error as { statusCode?: unknown }).statusCode
	return typeof status === "number" ? status : undefined
}

@Injectable()
export class PushSubscriptionsService {
	private readonly logger = new Logger(PushSubscriptionsService.name)
	private vapidKeyApplied: string | null = null

	private ensureVapid(): boolean {
		const config = vapidConfig()
		if (!config) return false
		if (this.vapidKeyApplied !== config.publicKey) {
			webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey)
			this.vapidKeyApplied = config.publicKey
		}
		return true
	}

	async subscribe(userId: string, input: PushSubscriptionInput): Promise<{ ok: boolean }> {
		if (!isAllowedPushEndpoint(input.endpoint)) {
			throw new ORPCError("BAD_REQUEST", { message: "Unsupported push endpoint" })
		}
		const now = new Date()
		const userAgent = input.userAgent?.slice(0, 512) ?? null
		await db
			.insert(pushSubscriptions)
			.values({
				userId,
				endpoint: input.endpoint,
				p256dh: input.keys.p256dh,
				auth: input.keys.auth,
				userAgent,
				lastUsedAt: now,
			})
			.onConflictDoUpdate({
				target: pushSubscriptions.endpoint,
				// The endpoint belongs to one browser; whoever signs in there last owns it.
				set: {
					userId,
					p256dh: input.keys.p256dh,
					auth: input.keys.auth,
					userAgent,
					lastUsedAt: now,
				},
			})
		return { ok: true }
	}

	async unsubscribe(userId: string, endpoint: string): Promise<{ ok: boolean }> {
		await db
			.delete(pushSubscriptions)
			.where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)))
		return { ok: true }
	}

	/**
	 * Push a QChat message to every subscription of the recipients (never the sender's).
	 * Never throws: a push failure must not break sending a message. Subscriptions the push
	 * service reports as gone (404/410) are deleted.
	 */
	async sendChatMessagePush(args: {
		recipientUserIds: string[]
		senderUserId: string
		payload: ChatPushPayload
	}): Promise<{ sent: number; removed: number }> {
		const result = { sent: 0, removed: 0 }
		try {
			if (!this.ensureVapid()) return result
			const recipients = [...new Set(args.recipientUserIds)].filter(
				id => Boolean(id) && id !== args.senderUserId
			)
			if (recipients.length === 0) return result

			const subscriptions = await db
				.select({
					id: pushSubscriptions.id,
					endpoint: pushSubscriptions.endpoint,
					p256dh: pushSubscriptions.p256dh,
					auth: pushSubscriptions.auth,
				})
				.from(pushSubscriptions)
				.where(inArray(pushSubscriptions.userId, recipients))
			if (subscriptions.length === 0) return result

			const body = JSON.stringify({
				...args.payload,
				body: truncatePushPreview(args.payload.body) || "Sent you a message",
			})
			const delivered: string[] = []
			const gone: string[] = []
			await Promise.all(
				subscriptions.map(async subscription => {
					try {
						await webpush.sendNotification(
							{
								endpoint: subscription.endpoint,
								keys: { p256dh: subscription.p256dh, auth: subscription.auth },
							},
							body,
							{ TTL: PUSH_TTL_SECONDS, urgency: "high" }
						)
						delivered.push(subscription.id)
					} catch (error) {
						const status = pushStatusCode(error)
						if (status === 404 || status === 410) {
							gone.push(subscription.id)
							return
						}
						this.logger.warn(
							`QChat push to subscription ${subscription.id} failed${status ? ` (HTTP ${status})` : ""}`
						)
					}
				})
			)
			if (gone.length > 0) {
				await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, gone))
			}
			if (delivered.length > 0) {
				await db
					.update(pushSubscriptions)
					.set({ lastUsedAt: new Date() })
					.where(inArray(pushSubscriptions.id, delivered))
			}
			result.sent = delivered.length
			result.removed = gone.length
		} catch (error) {
			this.logger.warn(
				`QChat push skipped: ${error instanceof Error ? error.message : String(error)}`
			)
		}
		return result
	}
}
