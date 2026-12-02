/**
 * Geometry for carrying a placed field from one page to another (QUA-786).
 *
 * Every page of the document is its own positioning context, and a field's
 * position is in PDF points from the top-left of the page it is on. A drag
 * that crosses a page boundary therefore has to answer two questions on every
 * move and on the drop: which page is under the pointer, and where on THAT
 * page the field lands. Both are pure functions of the page rectangles the
 * browser reports, so they live here where they can be tested without a DOM.
 *
 * The page is always taken from a hit-test of the pointer, never from
 * "whatever page is on screen": that was the bug the old single-page clamp was
 * guarding against.
 */

/** A rendered page as the browser reports it: client pixels, current zoom applied. */
export type PageBox = {
	pageNumber: number
	left: number
	top: number
	width: number
	height: number
}

export type PagePoint = { x: number; y: number }
export type FieldBoxSize = { width: number; height: number }

/** The page box that contains a client point, or null when the point is in a gutter or off the document. */
export function pageContainingPoint(
	pages: readonly PageBox[],
	clientX: number,
	clientY: number
): PageBox | null {
	return (
		pages.find(
			page =>
				clientX >= page.left &&
				clientX <= page.left + page.width &&
				clientY >= page.top &&
				clientY <= page.top + page.height
		) ?? null
	)
}

function distanceToBox(page: PageBox, clientX: number, clientY: number): number {
	const dx = Math.max(page.left - clientX, 0, clientX - (page.left + page.width))
	const dy = Math.max(page.top - clientY, 0, clientY - (page.top + page.height))
	return Math.hypot(dx, dy)
}

/**
 * The page the pointer is over, or the nearest one when it is between pages.
 *
 * A drop in the gutter between two pages, or past the end of the document,
 * snaps to the closest page instead of stranding the field nowhere. Ties go to
 * the lower page number, so a pointer exactly halfway resolves the same way
 * every time. Null only when there are no pages at all.
 */
export function pageUnderPointer(
	pages: readonly PageBox[],
	clientX: number,
	clientY: number
): PageBox | null {
	const inside = pageContainingPoint(pages, clientX, clientY)
	if (inside) return inside
	let nearest: PageBox | null = null
	let best = Number.POSITIVE_INFINITY
	for (const page of [...pages].sort((a, b) => a.pageNumber - b.pageNumber)) {
		const distance = distanceToBox(page, clientX, clientY)
		if (distance < best) {
			best = distance
			nearest = page
		}
	}
	return nearest
}

/** A client point in a page's own PDF points: `(client - rect) / scale`, the same as click-to-place. */
export function clientToPagePoint(
	page: PageBox,
	clientX: number,
	clientY: number,
	scale: number
): PagePoint {
	return {
		x: (clientX - page.left) / scale,
		y: (clientY - page.top) / scale,
	}
}

/** A page's size in PDF points. Pages can differ, so this is always per page. */
export function pageSizeInPoints(page: PageBox, scale: number): FieldBoxSize {
	return { width: page.width / scale, height: page.height / scale }
}

/** Keep the whole field box on the page: x in [0, pageWidth - width], y in [0, pageHeight - height]. */
export function clampFieldToPage(
	position: PagePoint,
	size: FieldBoxSize,
	pageSize: FieldBoxSize
): PagePoint {
	const maxX = Math.max(0, pageSize.width - size.width)
	const maxY = Math.max(0, pageSize.height - size.height)
	return {
		x: Math.min(Math.max(position.x, 0), maxX),
		y: Math.min(Math.max(position.y, 0), maxY),
	}
}

export type FieldDragTarget = {
	pageNumber: number
	x: number
	y: number
}

export type FieldDragResolution =
	| ({ refused: false } & FieldDragTarget)
	/** The pointer is over a page that cannot carry fields (the certificate page). */
	| { refused: true; pageNumber: number }

/**
 * Where a dragged field lands for a pointer position.
 *
 * `grabOffset` is where the pointer took hold of the field, in PDF points from
 * the field's top-left, so the box keeps the same spot under the pointer on
 * every page. Points are page-local, and the zoom is the same for every page,
 * so a field keeps its PDF-point size when it changes page; only its position
 * is converted and clamped against the target page's own size.
 */
export function resolveFieldDrag(input: {
	pages: readonly PageBox[]
	clientX: number
	clientY: number
	scale: number
	grabOffset: PagePoint
	size: FieldBoxSize
	isPageFieldable: (pageNumber: number) => boolean
}): FieldDragResolution | null {
	const { pages, clientX, clientY, scale, grabOffset, size, isPageFieldable } = input
	if (!(scale > 0)) return null
	const page = pageUnderPointer(pages, clientX, clientY)
	if (!page) return null
	if (!isPageFieldable(page.pageNumber)) {
		return { refused: true, pageNumber: page.pageNumber }
	}
	const pointer = clientToPagePoint(page, clientX, clientY, scale)
	const clamped = clampFieldToPage(
		{ x: pointer.x - grabOffset.x, y: pointer.y - grabOffset.y },
		size,
		pageSizeInPoints(page, scale)
	)
	return { refused: false, pageNumber: page.pageNumber, ...clamped }
}

/**
 * A target-page position as CSS `left`/`top` on the ORIGIN page's overlay.
 *
 * While the gesture is in flight the field's element still belongs to the page
 * it started on, so drawing it on another page means offsetting by the
 * distance between the two page boxes. The drop then re-renders it inside the
 * target page at exactly this spot, which is what keeps the drop from jumping.
 */
export function targetToOriginOffset(
	origin: PageBox,
	target: PageBox,
	position: PagePoint,
	scale: number
): { left: number; top: number } {
	return {
		left: target.left - origin.left + position.x * scale,
		top: target.top - origin.top + position.y * scale,
	}
}
