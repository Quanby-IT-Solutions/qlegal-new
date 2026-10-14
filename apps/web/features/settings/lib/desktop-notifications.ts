import { brand } from "@/core/brand/brand"
import { brandAssets } from "@/core/brand/brand-assets"

/**
 * OS desktop notifications (Windows/macOS bottom-right / Notification Center).
 * Uses a service worker when available — more reliable than `new Notification()`
 * while the tab is focused (Chrome/Edge often suppress page-created toasts).
 */

const DEFAULT_TITLE = "New client document upload"
const DEFAULT_BODY = "A principal uploaded a document for review."
const SW_PATH = "/sw-notifications.js"

let activeRegistration: ServiceWorkerRegistration | null = null

export type DesktopNotificationResult =
	| { ok: true }
	| {
			ok: false
			reason: "unsupported" | "denied" | "dismissed" | "insecure" | "failed"
			detail?: string
	  }

export function desktopNotificationsSupported(): boolean {
	return typeof window !== "undefined" && "Notification" in window
}

export function getDesktopNotificationPermission(): NotificationPermission | "unsupported" {
	if (!desktopNotificationsSupported()) return "unsupported"
	return Notification.permission
}

function isSecureNotificationContext(): boolean {
	if (typeof window === "undefined") return false
	return window.isSecureContext
}

/** Prompt the browser for desktop notification permission (must be from a user gesture). */
export async function requestDesktopNotificationPermission(): Promise<
	NotificationPermission | "unsupported"
> {
	if (!desktopNotificationsSupported()) return "unsupported"
	if (!isSecureNotificationContext()) return "denied"
	if (Notification.permission === "granted") {
		await ensureNotificationServiceWorker()
		return "granted"
	}
	if (Notification.permission === "denied") return "denied"
	try {
		const permission = await Notification.requestPermission()
		if (permission === "granted") {
			await ensureNotificationServiceWorker()
		}
		return permission
	} catch {
		return Notification.permission
	}
}

function notificationIconUrl(): string {
	try {
		return new URL(brandAssets.icon, window.location.origin).href
	} catch {
		return brandAssets.icon
	}
}

export async function ensureNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
	if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
		return null
	}
	if (activeRegistration) {
		return activeRegistration
	}
	try {
		const registration = await navigator.serviceWorker.register(SW_PATH, { scope: "/" })
		await navigator.serviceWorker.ready
		activeRegistration = registration
		return registration
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error)
		if (typeof console !== "undefined") {
			console.warn("[qlegal] notification service worker failed:", message)
		}
		return null
	}
}

function showPageNotification(
	title: string,
	body: string,
	icon: string,
	tag: string,
	onClickNavigate?: () => void
): boolean {
	const notification = new Notification(title, {
		body,
		icon,
		tag,
	})
	notification.onclick = () => {
		try {
			window.focus()
			onClickNavigate?.()
		} finally {
			notification.close()
		}
	}
	return true
}

/**
 * Show a system desktop notification.
 * Tries service-worker `showNotification` first, then falls back to `new Notification()`.
 */
export async function showDocumentUploadDesktopNotification(options?: {
	title?: string
	body?: string
	tag?: string
	href?: string
	onClickNavigate?: () => void
}): Promise<DesktopNotificationResult> {
	if (!desktopNotificationsSupported()) {
		return { ok: false, reason: "unsupported" }
	}
	if (!isSecureNotificationContext()) {
		return {
			ok: false,
			reason: "insecure",
			detail: "Desktop notifications require https:// or http://localhost.",
		}
	}
	if (Notification.permission === "denied") {
		return { ok: false, reason: "denied" }
	}
	if (Notification.permission !== "granted") {
		return { ok: false, reason: "dismissed" }
	}

	const title = options?.title ?? DEFAULT_TITLE
	const body = options?.body ?? DEFAULT_BODY
	const tag = options?.tag ?? "qlegal-document-upload"
	const href = options?.href ?? "/appointments"
	const icon = notificationIconUrl()

	const errors: string[] = []

	try {
		const registration = await ensureNotificationServiceWorker()
		if (registration) {
			await registration.showNotification(title, {
				body,
				icon,
				tag,
				requireInteraction: true,
				data: { url: href },
			})
			return { ok: true }
		}
	} catch (error) {
		errors.push(error instanceof Error ? error.message : String(error))
	}

	try {
		showPageNotification(title, body, icon, tag, options?.onClickNavigate)
		return { ok: true }
	} catch (error) {
		errors.push(error instanceof Error ? error.message : String(error))
		return {
			ok: false,
			reason: "failed",
			detail: errors.filter(Boolean).join(" | ") || "Notification API failed.",
		}
	}
}

/** Fire a one-off test notification (Settings → Allow / Test). */
export async function showTestDesktopNotification(): Promise<DesktopNotificationResult> {
	if (!desktopNotificationsSupported()) {
		return { ok: false, reason: "unsupported" }
	}
	if (!isSecureNotificationContext()) {
		return {
			ok: false,
			reason: "insecure",
			detail:
				"Open the app on http://localhost (or https) — desktop notifications are blocked on plain http IPs.",
		}
	}

	const permission = await requestDesktopNotificationPermission()
	if (permission === "denied") {
		return { ok: false, reason: "denied" }
	}
	if (permission !== "granted") {
		return { ok: false, reason: "dismissed" }
	}

	return showDocumentUploadDesktopNotification({
		title: `${brand.shortName} test notification`,
		body: "Desktop alerts are working. New uploads will appear here.",
		tag: `qlegal-desktop-test-${Date.now()}`,
		href: "/appointments",
	})
}
