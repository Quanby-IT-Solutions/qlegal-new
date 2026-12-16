/**
 * Closed-tab QChat notifications via Web Push. Subscribes this browser with the VAPID public key
 * from NEXT_PUBLIC_VAPID_PUBLIC_KEY and saves the subscription on the backend. Without the key
 * (or without browser support) everything here is a no-op.
 */

import { env } from "@/env"
import { orpcClient } from "@/services/orpc/client"
import { ensureNotificationServiceWorker } from "@/features/settings/lib/desktop-notifications"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const client = orpcClient as any

export function chatWebPushPublicKey(): string {
	return (env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "").trim()
}

export function chatWebPushSupported(): boolean {
	return (
		typeof window !== "undefined" &&
		"serviceWorker" in navigator &&
		"PushManager" in window &&
		chatWebPushPublicKey().length > 0
	)
}

/** VAPID keys are URL-safe base64; PushManager wants the raw bytes. */
export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
	const padding = "=".repeat((4 - (base64.length % 4)) % 4)
	const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/")
	const raw = atob(normalized)
	const bytes = new Uint8Array(new ArrayBuffer(raw.length))
	for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i)
	return bytes
}

/** Subscribes (or re-saves an existing subscription). Needs notification permission first. */
export async function subscribeChatWebPush(): Promise<boolean> {
	if (!chatWebPushSupported()) return false
	if (typeof Notification === "undefined" || Notification.permission !== "granted") return false
	const registration = await ensureNotificationServiceWorker()
	if (!registration) return false
	const subscription =
		(await registration.pushManager.getSubscription()) ??
		(await registration.pushManager.subscribe({
			userVisibleOnly: true,
			applicationServerKey: urlBase64ToUint8Array(chatWebPushPublicKey()),
		}))
	const json = subscription.toJSON()
	if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) return false
	await client.pushSubscription.subscribe({
		endpoint: json.endpoint,
		keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
		userAgent: navigator.userAgent.slice(0, 512),
	})
	return true
}

/** Removes this browser's subscription from the backend and the browser. Never throws. */
export async function unsubscribeChatWebPush(): Promise<void> {
	try {
		if (typeof window === "undefined" || !("serviceWorker" in navigator)) return
		const registration = await navigator.serviceWorker.getRegistration("/")
		const subscription = await registration?.pushManager?.getSubscription()
		if (!subscription) return
		try {
			await client.pushSubscription.unsubscribe({ endpoint: subscription.endpoint })
		} catch {
			// The backend also drops it on the next 404/410.
		}
		await subscription.unsubscribe()
	} catch {
		// Nothing to clean up.
	}
}
