/**
 * QChat desktop pop-ups (browser Notification) for messages that arrive while the tab is hidden
 * or not focused. Off until the user turns them on from the QChat header, which is also when the
 * browser permission prompt is shown (never on page load).
 */

import {
	ensureNotificationServiceWorker,
	getDesktopNotificationPermission,
} from "@/features/settings/lib/desktop-notifications"

export const CHAT_DESKTOP_NOTIFICATIONS_STORAGE_KEY = "qchat:desktop-notifications"
const PREVIEW_MAX_LENGTH = 120

export function chatConversationHref(conversationId: string): string {
	return `/qchat?conversation=${encodeURIComponent(conversationId)}`
}

/** Same tag as the closed-tab push, so the two replace each other instead of stacking. */
export function chatNotificationTag(conversationId: string): string {
	return `qchat-${conversationId}`
}

export function truncateChatPreview(text: string | null | undefined, max = PREVIEW_MAX_LENGTH): string {
	const clean = (text ?? "").replace(/\s+/g, " ").trim()
	if (clean.length <= max) return clean
	return `${clean.slice(0, max - 1).trimEnd()}…`
}

export type ChatDesktopDecisionInput = {
	senderUserId?: string | null
	currentUserId: string
	enabled: boolean
	permission: NotificationPermission | "unsupported"
	tabVisible: boolean
	tabFocused: boolean
}

/** Pop up only for someone else's message, when turned on and allowed, and the tab is not in view. */
export function shouldShowChatDesktopNotification(input: ChatDesktopDecisionInput): boolean {
	if (!input.enabled || input.permission !== "granted") return false
	if (input.senderUserId && input.currentUserId && input.senderUserId === input.currentUserId) {
		return false
	}
	return !(input.tabVisible && input.tabFocused)
}

// ---- on/off preference (localStorage, default off) ----

const listeners = new Set<() => void>()

export function isChatDesktopNotificationsEnabled(): boolean {
	if (typeof window === "undefined") return false
	try {
		return window.localStorage.getItem(CHAT_DESKTOP_NOTIFICATIONS_STORAGE_KEY) === "1"
	} catch {
		return false
	}
}

export function setChatDesktopNotificationsEnabled(enabled: boolean): void {
	if (typeof window === "undefined") return
	try {
		if (enabled) window.localStorage.setItem(CHAT_DESKTOP_NOTIFICATIONS_STORAGE_KEY, "1")
		else window.localStorage.removeItem(CHAT_DESKTOP_NOTIFICATIONS_STORAGE_KEY)
	} catch {
		// Storage can be unavailable (private mode).
	}
	for (const listener of listeners) listener()
}

export function subscribeChatDesktopNotificationsEnabled(listener: () => void): () => void {
	listeners.add(listener)
	const onStorage = (event: StorageEvent) => {
		if (event.key === null || event.key === CHAT_DESKTOP_NOTIFICATIONS_STORAGE_KEY) listener()
	}
	if (typeof window !== "undefined") window.addEventListener("storage", onStorage)
	return () => {
		listeners.delete(listener)
		if (typeof window !== "undefined") window.removeEventListener("storage", onStorage)
	}
}

// ---- showing ----

/** Shows the pop-up when the rules allow it. Clicking it focuses the tab and opens the chat. */
export async function notifyChatDesktop(input: {
	conversationId: string
	senderUserId?: string | null
	senderName?: string | null
	preview?: string | null
	currentUserId: string
}): Promise<boolean> {
	if (typeof window === "undefined" || typeof document === "undefined") return false
	const allowed = shouldShowChatDesktopNotification({
		senderUserId: input.senderUserId,
		currentUserId: input.currentUserId,
		enabled: isChatDesktopNotificationsEnabled(),
		permission: getDesktopNotificationPermission(),
		tabVisible: document.visibilityState === "visible",
		tabFocused: typeof document.hasFocus === "function" ? document.hasFocus() : true,
	})
	if (!allowed) return false

	const title = input.senderName?.trim() || "New message"
	const body = truncateChatPreview(input.preview) || "Sent you a message"
	const tag = chatNotificationTag(input.conversationId)
	const href = chatConversationHref(input.conversationId)
	const icon = "/apple-touch-icon.png"

	try {
		const registration = await ensureNotificationServiceWorker()
		if (registration) {
			// The service worker's click handler focuses a tab and opens data.url.
			await registration.showNotification(title, { body, tag, icon, data: { url: href } })
			return true
		}
	} catch {
		// Fall back to a page notification below.
	}
	try {
		const notification = new Notification(title, { body, tag, icon })
		notification.onclick = () => {
			window.focus()
			window.location.assign(href)
			notification.close()
		}
		return true
	} catch {
		return false
	}
}
