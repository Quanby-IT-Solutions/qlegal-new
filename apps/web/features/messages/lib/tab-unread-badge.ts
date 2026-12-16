/**
 * Facebook-style tab badge for unread QChat messages: "(N) " in front of the document title and
 * a red count dot drawn on the favicon. Both go back to normal when N is 0.
 */

const TITLE_PREFIX = /^\(\d+\+?\)\s+/

type UnreadConversation = { unreadCount?: number | null }

/** Total unread DMs across conversations (negative or missing counts count as 0). */
export function totalUnreadCount(conversations: readonly UnreadConversation[] | null | undefined): number {
	let total = 0
	for (const conversation of conversations ?? []) {
		const count = Number(conversation.unreadCount ?? 0)
		if (Number.isFinite(count) && count > 0) total += Math.floor(count)
	}
	return total
}

/** "(3) QChat" for 3 unread, "(99+) …" above 99, and the plain title for 0. Never doubles the prefix. */
export function formatUnreadTitle(title: string, count: number): string {
	const base = title.replace(TITLE_PREFIX, "")
	if (count <= 0) return base
	return `(${count > 99 ? "99+" : count}) ${base}`
}

/** Text drawn on the favicon dot: the count up to 9, then "9+". */
export function faviconBadgeLabel(count: number): string {
	if (count <= 0) return ""
	return count > 9 ? "9+" : String(count)
}

/**
 * Draws the favicon (when given) with a red badge in the top-right corner and returns a PNG data
 * URL, or null when canvas is unavailable.
 */
export function drawFaviconBadge(
	image: CanvasImageSource | null,
	count: number,
	size = 32
): string | null {
	if (typeof document === "undefined") return null
	try {
		const canvas = document.createElement("canvas")
		canvas.width = size
		canvas.height = size
		const ctx = canvas.getContext("2d")
		if (!ctx) return null
		if (image) {
			try {
				ctx.drawImage(image, 0, 0, size, size)
			} catch {
				// A favicon that cannot be drawn still gets the badge.
			}
		}
		const radius = size * 0.32
		const cx = size - radius
		const cy = radius
		ctx.beginPath()
		ctx.arc(cx, cy, radius, 0, Math.PI * 2)
		ctx.fillStyle = "#e41e3f"
		ctx.fill()
		ctx.lineWidth = Math.max(1, size / 16)
		ctx.strokeStyle = "#ffffff"
		ctx.stroke()
		const label = faviconBadgeLabel(count)
		if (label) {
			ctx.fillStyle = "#ffffff"
			ctx.font = `bold ${Math.round(radius * (label.length > 1 ? 1.05 : 1.35))}px sans-serif`
			ctx.textAlign = "center"
			ctx.textBaseline = "middle"
			ctx.fillText(label, cx, cy + size * 0.02)
		}
		return canvas.toDataURL("image/png")
	} catch {
		return null
	}
}
