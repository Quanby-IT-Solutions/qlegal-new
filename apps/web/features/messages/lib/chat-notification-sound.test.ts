import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	CHAT_NOTIFICATION_COOLDOWN_MS,
	CHAT_NOTIFICATION_SOUND_SRC,
	CHAT_NOTIFICATION_SOUND_VOLUME,
	getViewedChatConversationIds,
	isChatNotificationSoundMuted,
	notifyIncomingChatMessage,
	registerViewedChatConversation,
	resetChatNotificationSoundStateForTests,
	setChatNotificationSoundMuted,
	shouldPlayChatNotificationSound,
} from "./chat-notification-sound"

const base = {
	senderUserId: "peer",
	currentUserId: "me",
	conversationId: "c1",
	viewedConversationIds: [] as string[],
	muted: false,
	tabVisible: true,
	tabFocused: true,
	now: 10_000,
	lastPlayedAt: null as number | null,
}

describe("shouldPlayChatNotificationSound", () => {
	it("plays for a message from someone else in a conversation that is not open", () => {
		expect(shouldPlayChatNotificationSound(base)).toBe(true)
	})

	it("skips your own messages", () => {
		expect(shouldPlayChatNotificationSound({ ...base, senderUserId: "me" })).toBe(false)
	})

	it("skips when muted", () => {
		expect(shouldPlayChatNotificationSound({ ...base, muted: true })).toBe(false)
	})

	it("skips the open conversation while the tab is visible and focused", () => {
		expect(shouldPlayChatNotificationSound({ ...base, viewedConversationIds: ["c1"] })).toBe(false)
	})

	it("plays for the open conversation when the tab is hidden or not focused", () => {
		expect(
			shouldPlayChatNotificationSound({ ...base, viewedConversationIds: ["c1"], tabVisible: false })
		).toBe(true)
		expect(
			shouldPlayChatNotificationSound({ ...base, viewedConversationIds: ["c1"], tabFocused: false })
		).toBe(true)
	})

	it("plays for a different conversation even while one is open", () => {
		expect(
			shouldPlayChatNotificationSound({ ...base, conversationId: "c2", viewedConversationIds: ["c1"] })
		).toBe(true)
	})

	it("rings at most once per cooldown window", () => {
		expect(
			shouldPlayChatNotificationSound({ ...base, lastPlayedAt: 10_000 - CHAT_NOTIFICATION_COOLDOWN_MS + 1 })
		).toBe(false)
		expect(
			shouldPlayChatNotificationSound({ ...base, lastPlayedAt: 10_000 - CHAT_NOTIFICATION_COOLDOWN_MS })
		).toBe(true)
	})
})

describe("notifyIncomingChatMessage", () => {
	let play: ReturnType<typeof vi.fn>
	let instances: number
	let lastAudio: { volume: number; src: string } | null

	beforeEach(() => {
		resetChatNotificationSoundStateForTests()
		window.localStorage.clear()
		play = vi.fn(() => Promise.resolve())
		instances = 0
		lastAudio = null
		vi.stubGlobal(
			"Audio",
			class {
				volume = 1
				currentTime = 0
				preload = ""
				src: string
				constructor(src: string) {
					instances++
					this.src = src
					lastAudio = this
				}
				play = play
			}
		)
		vi.spyOn(document, "hasFocus").mockReturnValue(true)
		vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible")
	})

	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})

	it("plays the mp3 at moderate volume and reuses one Audio instance", () => {
		expect(
			notifyIncomingChatMessage({ conversationId: "c1", senderUserId: "peer", currentUserId: "me", now: 1000 })
		).toBe(true)
		expect(
			notifyIncomingChatMessage({ conversationId: "c1", senderUserId: "peer", currentUserId: "me", now: 6000 })
		).toBe(true)
		expect(play).toHaveBeenCalledTimes(2)
		expect(instances).toBe(1)
		expect(lastAudio?.src).toBe(CHAT_NOTIFICATION_SOUND_SRC)
		expect(lastAudio?.volume).toBe(CHAT_NOTIFICATION_SOUND_VOLUME)
	})

	it("applies the cooldown across a burst", () => {
		notifyIncomingChatMessage({ conversationId: "c1", senderUserId: "peer", currentUserId: "me", now: 1000 })
		expect(
			notifyIncomingChatMessage({ conversationId: "c2", senderUserId: "peer", currentUserId: "me", now: 2000 })
		).toBe(false)
		expect(play).toHaveBeenCalledTimes(1)
	})

	it("skips your own message", () => {
		expect(
			notifyIncomingChatMessage({ conversationId: "c1", senderUserId: "me", currentUserId: "me", now: 1000 })
		).toBe(false)
		expect(play).not.toHaveBeenCalled()
	})

	it("skips the focused conversation that is open, and plays again once it closes", () => {
		const close = registerViewedChatConversation("c1")
		expect(getViewedChatConversationIds()).toEqual(["c1"])
		expect(
			notifyIncomingChatMessage({ conversationId: "c1", senderUserId: "peer", currentUserId: "me", now: 1000 })
		).toBe(false)
		close()
		expect(
			notifyIncomingChatMessage({ conversationId: "c1", senderUserId: "peer", currentUserId: "me", now: 2000 })
		).toBe(true)
	})

	it("respects the mute toggle, which is off (sound on) by default and saved in localStorage", () => {
		expect(isChatNotificationSoundMuted()).toBe(false)
		setChatNotificationSoundMuted(true)
		expect(window.localStorage.getItem("qchat:notification-sound-muted")).toBe("1")
		expect(
			notifyIncomingChatMessage({ conversationId: "c1", senderUserId: "peer", currentUserId: "me", now: 1000 })
		).toBe(false)
		setChatNotificationSoundMuted(false)
		expect(
			notifyIncomingChatMessage({ conversationId: "c1", senderUserId: "peer", currentUserId: "me", now: 1000 })
		).toBe(true)
	})

	it("ignores autoplay rejections", async () => {
		play.mockImplementation(() => {
			throw new Error("NotAllowedError")
		})
		expect(() =>
			notifyIncomingChatMessage({ conversationId: "c1", senderUserId: "peer", currentUserId: "me", now: 1000 })
		).not.toThrow()
		await Promise.resolve()
	})
})
