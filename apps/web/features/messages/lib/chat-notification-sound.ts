/**
 * QChat notification sound.
 *
 * Plays /sounds/chat-notification.mp3 for incoming chat messages from other users, with
 * anti-annoyance rules:
 * - never for your own messages,
 * - silent while you are looking at that exact conversation in a focused, visible tab,
 * - at most once every {@link CHAT_NOTIFICATION_COOLDOWN_MS} ms, so a burst rings once,
 * - a mute toggle stored in localStorage (sound on by default).
 */

export const CHAT_NOTIFICATION_SOUND_SRC = "/sounds/chat-notification.mp3"
export const CHAT_NOTIFICATION_SOUND_VOLUME = 0.6
export const CHAT_NOTIFICATION_COOLDOWN_MS = 4000
export const CHAT_NOTIFICATION_MUTED_STORAGE_KEY = "qchat:notification-sound-muted"

export type ChatNotificationDecisionInput = {
	/** Sender of the new message, when known (the `dm:message` payload carries it). */
	senderUserId?: string | null
	currentUserId: string
	conversationId?: string | null
	/** Conversations the user currently has open on screen. */
	viewedConversationIds: Iterable<string>
	muted: boolean
	tabVisible: boolean
	tabFocused: boolean
	now: number
	lastPlayedAt: number | null
	cooldownMs?: number
}

/** Pure decision: should this incoming message ring? */
export function shouldPlayChatNotificationSound(input: ChatNotificationDecisionInput): boolean {
	if (input.muted) return false
	if (input.senderUserId && input.currentUserId && input.senderUserId === input.currentUserId) {
		return false
	}
	const cooldown = input.cooldownMs ?? CHAT_NOTIFICATION_COOLDOWN_MS
	if (input.lastPlayedAt !== null && input.now - input.lastPlayedAt < cooldown) return false

	if (input.conversationId && input.tabVisible && input.tabFocused) {
		for (const id of input.viewedConversationIds) {
			if (id === input.conversationId) return false
		}
	}
	return true
}

// ---- mute preference (localStorage, default: sound on) ----

const muteListeners = new Set<() => void>()

export function isChatNotificationSoundMuted(): boolean {
	if (typeof window === "undefined") return false
	try {
		return window.localStorage.getItem(CHAT_NOTIFICATION_MUTED_STORAGE_KEY) === "1"
	} catch {
		return false
	}
}

export function setChatNotificationSoundMuted(muted: boolean): void {
	if (typeof window === "undefined") return
	try {
		if (muted) window.localStorage.setItem(CHAT_NOTIFICATION_MUTED_STORAGE_KEY, "1")
		else window.localStorage.removeItem(CHAT_NOTIFICATION_MUTED_STORAGE_KEY)
	} catch {
		// Storage can be unavailable (private mode); the toggle still works for this page.
	}
	for (const listener of muteListeners) listener()
}

export function subscribeChatNotificationSoundMuted(listener: () => void): () => void {
	muteListeners.add(listener)
	const onStorage = (event: StorageEvent) => {
		if (event.key === null || event.key === CHAT_NOTIFICATION_MUTED_STORAGE_KEY) listener()
	}
	if (typeof window !== "undefined") window.addEventListener("storage", onStorage)
	return () => {
		muteListeners.delete(listener)
		if (typeof window !== "undefined") window.removeEventListener("storage", onStorage)
	}
}

// ---- conversations currently open on screen ----

const viewedConversations = new Map<string, number>()

/** Marks a conversation as open on screen; call the returned function when it closes. */
export function registerViewedChatConversation(conversationId: string): () => void {
	if (!conversationId) return () => {}
	viewedConversations.set(conversationId, (viewedConversations.get(conversationId) ?? 0) + 1)
	let released = false
	return () => {
		if (released) return
		released = true
		const count = (viewedConversations.get(conversationId) ?? 1) - 1
		if (count <= 0) viewedConversations.delete(conversationId)
		else viewedConversations.set(conversationId, count)
	}
}

export function getViewedChatConversationIds(): string[] {
	return [...viewedConversations.keys()]
}

// ---- playback ----

let sharedAudio: HTMLAudioElement | null = null
let lastPlayedAt: number | null = null

function getAudio(): HTMLAudioElement | null {
	if (typeof window === "undefined" || typeof Audio === "undefined") return null
	if (!sharedAudio) {
		sharedAudio = new Audio(CHAT_NOTIFICATION_SOUND_SRC)
		sharedAudio.preload = "auto"
	}
	sharedAudio.volume = CHAT_NOTIFICATION_SOUND_VOLUME
	return sharedAudio
}

/**
 * Rings for a new message when the rules allow it. Returns true when playback was attempted.
 */
export function notifyIncomingChatMessage(input: {
	conversationId?: string | null
	senderUserId?: string | null
	currentUserId: string
	now?: number
}): boolean {
	if (typeof window === "undefined" || typeof document === "undefined") return false
	const now = input.now ?? Date.now()
	const allowed = shouldPlayChatNotificationSound({
		senderUserId: input.senderUserId,
		currentUserId: input.currentUserId,
		conversationId: input.conversationId,
		viewedConversationIds: viewedConversations.keys(),
		muted: isChatNotificationSoundMuted(),
		tabVisible: document.visibilityState === "visible",
		tabFocused: typeof document.hasFocus === "function" ? document.hasFocus() : true,
		now,
		lastPlayedAt,
	})
	if (!allowed) return false

	const audio = getAudio()
	if (!audio) return false
	lastPlayedAt = now
	try {
		audio.currentTime = 0
		// Browsers block audio until the user has interacted with the page; ignore rejections.
		void Promise.resolve(audio.play()).catch(() => undefined)
	} catch {
		// Playback failures are non-fatal.
	}
	return true
}

/** Test helper: forgets playback state, the audio instance and viewed conversations. */
export function resetChatNotificationSoundStateForTests(): void {
	sharedAudio = null
	lastPlayedAt = null
	viewedConversations.clear()
}
