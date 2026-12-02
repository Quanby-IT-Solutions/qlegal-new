/**
 * Backing-store size for a canvas, in device pixels.
 *
 * A canvas has two independent sizes: the CSS box it occupies and the
 * `width`/`height` attributes that define its pixel buffer. When they disagree
 * the browser stretches the buffer to fill the box, so anything drawn in it
 * comes out distorted by exactly the ratio between the two aspect ratios.
 *
 * The signature pad used to pin the buffer to a fixed 500x200 while the element
 * was `w-full` at 200px tall, so a signature drawn in a 700px-wide dialog was
 * stored horizontally stretched by 1.4x, and one drawn on a 360px phone was
 * squashed to 0.72x. Deriving the buffer from the measured box keeps the two
 * aspect ratios identical, which is what removes the distortion.
 */

/**
 * Above this, the buffer costs memory and encode time out of proportion to the
 * quality gained — a 3x phone in a wide dialog would otherwise allocate a
 * buffer several times larger than anything downstream can use.
 */
const MAX_PIXEL_RATIO = 2

/** Guards against a zero-size measurement taken before layout has settled. */
const MIN_DIMENSION = 1

export type CanvasBackingSize = {
	/** `canvas.width` — device pixels. */
	width: number
	/** `canvas.height` — device pixels. */
	height: number
	/** The factor the 2D context must be scaled by so drawing uses CSS pixels. */
	ratio: number
}

export function computeCanvasBackingSize(input: {
	cssWidth: number
	cssHeight: number
	devicePixelRatio: number
}): CanvasBackingSize | null {
	const { cssWidth, cssHeight } = input

	// Before layout settles the element can measure zero. Sizing to that would
	// throw away the buffer and leave a canvas nothing can be drawn on, so the
	// caller is told to keep what it has and wait for the next measurement.
	if (cssWidth < MIN_DIMENSION || cssHeight < MIN_DIMENSION) {
		return null
	}

	const ratio = Math.min(Math.max(input.devicePixelRatio || 1, 1), MAX_PIXEL_RATIO)

	return {
		// Rounded, because a fractional buffer size is truncated by the browser
		// and would reintroduce a small aspect mismatch.
		width: Math.round(cssWidth * ratio),
		height: Math.round(cssHeight * ratio),
		ratio,
	}
}
