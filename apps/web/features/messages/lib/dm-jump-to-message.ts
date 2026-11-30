import { prefersReducedMotion } from "@/features/messages/lib/dm-file-blob"

/** T-013 §5.3: the DOM id of a message row (`id` and `data-message-id` sit on the same row). */
export function dmMessageRowId(messageId: string): string {
	return `dm-msg-${messageId}`
}

export const DM_JUMP_HIGHLIGHT_MS = 1200

/** Ring on the bubble, not the row: a 2px page-colour gap, then a 2px ring (§5.3). */
const HIGHLIGHT_SHADOW = "0 0 0 2px var(--background), 0 0 0 4px var(--ring)"

export function findDmMessageRow(
	messageId: string,
	root: ParentNode = document
): HTMLElement | null {
	return root.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(messageId)}"]`)
}

/**
 * Scrolls the row into view, focuses it, and rings its first bubble for 1.2s. With
 * `prefers-reduced-motion` the scroll is instant and the ring has no fade.
 */
export function jumpToDmMessageRow(row: HTMLElement): void {
	const reduced = prefersReducedMotion()
	row.scrollIntoView?.({ block: "center", behavior: reduced ? "instant" : "smooth" })
	if (!row.hasAttribute("tabindex")) row.setAttribute("tabindex", "-1")
	row.focus({ preventScroll: true })
	const bubble =
		row.querySelector<HTMLElement>('[data-slot="chat-bubble-message"]') ??
		row.querySelector<HTMLElement>("[data-dm-bubble]") ??
		row
	const previous = { boxShadow: bubble.style.boxShadow, transition: bubble.style.transition }
	if (!reduced) bubble.style.transition = "box-shadow 200ms ease-out"
	bubble.style.boxShadow = HIGHLIGHT_SHADOW
	window.setTimeout(() => {
		bubble.style.boxShadow = previous.boxShadow
		window.setTimeout(() => (bubble.style.transition = previous.transition), reduced ? 0 : 200)
	}, DM_JUMP_HIGHLIGHT_MS)
}

export const DM_JUMP_MISS_MESSAGE = "Couldn't find the original message"
