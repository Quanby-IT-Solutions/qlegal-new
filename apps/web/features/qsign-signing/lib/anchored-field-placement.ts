/**
 * Where a card that belongs to one PDF field sits inside the ceremony layout.
 *
 * Pure so it can be tested without a browser. Rects are viewport rects
 * (getBoundingClientRect); the result is relative to the container, which is the
 * card's positioned parent. Below the field when it fits, otherwise above, otherwise
 * clamped inside the container. `null` field = no visible anchor: centred. On a phone-width
 * container it is a bottom sheet (the field stays highlighted and scrolled into view above it).
 */
export type PlacementRect = { top: number; left: number; width: number; height: number }

export type AnchoredPlacement = {
	top: number
	left: number
	width: number
	side: "below" | "above" | "center" | "sheet"
}

/** Below this container width (phones) the card is a bottom sheet instead of a popover. */
export const ANCHORED_SHEET_MAX_WIDTH = 640

const GAP = 8
const EDGE = 8

export function anchoredFieldPlacement(args: {
	container: PlacementRect
	field: PlacementRect | null
	cardHeight: number
	maxCardWidth?: number
}): AnchoredPlacement {
	const { container, field, cardHeight } = args
	if (container.width < ANCHORED_SHEET_MAX_WIDTH) {
		return {
			top: Math.max(0, container.height - cardHeight),
			left: 0,
			width: container.width,
			side: "sheet",
		}
	}
	const width = Math.max(0, Math.min(args.maxCardWidth ?? 380, container.width - EDGE * 2))
	const clampLeft = (left: number) =>
		Math.min(Math.max(left, EDGE), Math.max(EDGE, container.width - width - EDGE))
	const clampTop = (top: number) =>
		Math.min(Math.max(top, EDGE), Math.max(EDGE, container.height - cardHeight - EDGE))

	const fieldVisible =
		field !== null &&
		field.width > 0 &&
		field.height > 0 &&
		field.top + field.height > container.top &&
		field.top < container.top + container.height
	if (!field || !fieldVisible) {
		return {
			top: clampTop((container.height - cardHeight) / 2),
			left: clampLeft((container.width - width) / 2),
			width,
			side: "center",
		}
	}

	const fieldTop = field.top - container.top
	const fieldBottom = fieldTop + field.height
	const left = clampLeft(field.left - container.left + field.width / 2 - width / 2)
	if (fieldBottom + GAP + cardHeight <= container.height - EDGE) {
		return { top: fieldBottom + GAP, left, width, side: "below" }
	}
	if (fieldTop - GAP - cardHeight >= EDGE) {
		return { top: fieldTop - GAP - cardHeight, left, width, side: "above" }
	}
	return { top: clampTop(fieldBottom + GAP), left, width, side: "below" }
}
