export type FitMode = "page" | "width"

export type Size = {
	width: number
	height: number
}

/** Beyond this the page is bigger than anyone asked for on first view. */
const MAX_FIT_SCALE = 2.5

/** Below this the document is unreadable and something has gone wrong upstream. */
const MIN_FIT_SCALE = 0.2

/**
 * The zoom level that fits a page into the space available.
 *
 * `"page"` shows the whole page at once. `"width"` fills the width and lets the
 * page run off the bottom, which is the only sensible choice on a phone: the
 * width is always the binding constraint there, so fitting the page shrinks the
 * document to suit a dimension nobody is short of, and making the container
 * taller does not help.
 *
 * Returns null when the inputs cannot produce a usable scale, so the caller
 * leaves the current zoom alone rather than snapping to something absurd.
 */
export function computeFitScale(input: {
	fitMode: FitMode
	available: Size
	page: Size
}): number | null {
	const { fitMode, available, page } = input

	if (page.width <= 0 || available.width <= 0) {
		return null
	}

	const scaleX = available.width / page.width

	if (fitMode === "width") {
		const fitScale = Math.min(scaleX, MAX_FIT_SCALE)
		return fitScale >= MIN_FIT_SCALE ? fitScale : null
	}

	// Fitting the whole page needs a usable height to fit into; without one,
	// falling back to the width is better than returning nothing.
	if (page.height <= 0 || available.height <= 0) {
		const fitScale = Math.min(scaleX, MAX_FIT_SCALE)
		return fitScale >= MIN_FIT_SCALE ? fitScale : null
	}

	const scaleY = available.height / page.height
	const fitScale = Math.min(scaleX, scaleY, MAX_FIT_SCALE)

	return fitScale >= MIN_FIT_SCALE ? fitScale : null
}

/**
 * Viewport width below which an automatic fit fills the width.
 *
 * Shared by the placement editor and the signing viewer so a document opens
 * at the same default zoom in both. It is the width at which the placement
 * layout stops being a side-by-side desktop grid.
 */
export const AUTO_FIT_MOBILE_BREAKPOINT = 1280

/**
 * The zoom a document opens at, given the fit-to-width result.
 *
 * Small screens fill the width. Desktop never goes above 100%: large monitors
 * keep the default, smaller panes scale down. The placement editor and the
 * signing viewer both use this, so a field plotted at one size is not shown
 * at a different one when it is signed.
 */
export function defaultFitScale(fitScale: number, isMobile: boolean): number {
	return isMobile ? fitScale : Math.min(1, fitScale)
}
