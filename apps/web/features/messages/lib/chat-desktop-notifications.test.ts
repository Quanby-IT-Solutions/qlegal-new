import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	chatConversationHref,
	chatNotificationTag,
	isChatDesktopNotificationsEnabled,
	setChatDesktopNotificationsEnabled,
	shouldShowChatDesktopNotification,
	truncateChatPreview,
} from "./chat-desktop-notifications"
import { urlBase64ToUint8Array } from "./chat-web-push"

const base = {
	senderUserId: "peer",
	currentUserId: "me",
	enabled: true,
	permission: "granted" as NotificationPermission | "unsupported",
	tabVisible: false,
	tabFocused: false,
}

describe("shouldShowChatDesktopNotification", () => {
	it("pops up for someone else's message while the tab is hidden", () => {
		expect(shouldShowChatDesktopNotification(base)).toBe(true)
	})

	it("pops up while the tab is visible but not focused", () => {
		expect(shouldShowChatDesktopNotification({ ...base, tabVisible: true })).toBe(true)
	})

	it("stays quiet while the tab is visible and focused", () => {
		expect(shouldShowChatDesktopNotification({ ...base, tabVisible: true, tabFocused: true })).toBe(
			false
		)
	})

	it("never pops up for your own message", () => {
		expect(shouldShowChatDesktopNotification({ ...base, senderUserId: "me" })).toBe(false)
	})

	it("needs the setting on and the permission granted", () => {
		expect(shouldShowChatDesktopNotification({ ...base, enabled: false })).toBe(false)
		expect(shouldShowChatDesktopNotification({ ...base, permission: "default" })).toBe(false)
		expect(shouldShowChatDesktopNotification({ ...base, permission: "denied" })).toBe(false)
		expect(shouldShowChatDesktopNotification({ ...base, permission: "unsupported" })).toBe(false)
	})
})

describe("desktop pop-up setting", () => {
	beforeEach(() => window.localStorage.clear())
	afterEach(() => window.localStorage.clear())

	it("is off by default and saved in localStorage", () => {
		expect(isChatDesktopNotificationsEnabled()).toBe(false)
		setChatDesktopNotificationsEnabled(true)
		expect(isChatDesktopNotificationsEnabled()).toBe(true)
		expect(window.localStorage.getItem("qchat:desktop-notifications")).toBe("1")
		setChatDesktopNotificationsEnabled(false)
		expect(isChatDesktopNotificationsEnabled()).toBe(false)
	})
})

describe("helpers", () => {
	it("builds the conversation link and tag", () => {
		expect(chatConversationHref("a b")).toBe("/qchat?conversation=a%20b")
		expect(chatNotificationTag("c1")).toBe("qchat-c1")
	})

	it("shortens previews", () => {
		expect(truncateChatPreview("  hi\n there ")).toBe("hi there")
		expect(truncateChatPreview(null)).toBe("")
		const short = truncateChatPreview("x".repeat(300))
		expect(short).toHaveLength(120)
		expect(short.endsWith("…")).toBe(true)
	})

	it("decodes a URL-safe base64 VAPID key", () => {
		expect(Array.from(urlBase64ToUint8Array("AQID_-8"))).toEqual([1, 2, 3, 255, 239])
	})
})
