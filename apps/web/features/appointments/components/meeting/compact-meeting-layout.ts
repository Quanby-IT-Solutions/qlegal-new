/**
 * Pure layout math for the compact (mobile / tablet portrait) live session stage.
 *
 * Roles:
 * - An explicit (local) pin wins: the pinned tile is primary. With two attendees the other
 *   person becomes the PiP, so pinning yourself puts your own tile big.
 * - Otherwise a screen share takes the primary slot; the ENP leads the strip.
 * - Exactly two camera attendees: the other person is primary, the local user is a PiP.
 * - Three or more: the ENP is primary for everyone; the rest go in a paged strip.
 * - No ENP present: the local participant is primary.
 * Active speaker never reorders anything (the stage only draws a ring).
 */

export type CompactTrackKind = "camera" | "screenShare"

export type CompactTrack = {
	id: string
	kind: CompactTrackKind
	identity: string
	isLocal: boolean
	isEnp: boolean
	/** ms epoch; used for a stable strip order. */
	joinedAt: number
}

export type CompactLayoutMode =
	| "empty"
	| "solo"
	| "pair-pip"
	| "primary-strip"
	| "share-strip"
	| "pinned-strip"

export type CompactLayout = {
	mode: CompactLayoutMode
	primaryId: string | null
	pipId: string | null
	stripIds: string[]
}

function byJoinOrder(a: CompactTrack, b: CompactTrack): number {
	if (a.joinedAt !== b.joinedAt) return a.joinedAt - b.joinedAt
	return a.identity < b.identity ? -1 : a.identity > b.identity ? 1 : 0
}

/** ENP first, then the local user, then everyone else by join time. */
function stripOrder(a: CompactTrack, b: CompactTrack): number {
	if (a.isEnp !== b.isEnp) return a.isEnp ? -1 : 1
	if (a.isLocal !== b.isLocal) return a.isLocal ? -1 : 1
	return byJoinOrder(a, b)
}

export function deriveCompactLayout(
	tracks: CompactTrack[],
	pinnedId?: string | null
): CompactLayout {
	const cameras = tracks.filter(track => track.kind === "camera")
	const shares = tracks.filter(track => track.kind === "screenShare").sort(byJoinOrder)
	const pinned = pinnedId ? tracks.find(track => track.id === pinnedId) : undefined

	if (pinned) {
		if (tracks.length === 1) {
			return { mode: "solo", primaryId: pinned.id, pipId: null, stripIds: [] }
		}
		if (shares.length === 0 && cameras.length === 2) {
			const other = cameras.find(track => track.id !== pinned.id)!
			return { mode: "pair-pip", primaryId: pinned.id, pipId: other.id, stripIds: [] }
		}
		return {
			mode: "pinned-strip",
			primaryId: pinned.id,
			pipId: null,
			stripIds: [
				...cameras.filter(track => track.id !== pinned.id).sort(stripOrder),
				...shares.filter(track => track.id !== pinned.id),
			].map(track => track.id),
		}
	}

	if (shares.length > 0) {
		const primary = shares[0]!
		const rest = [...cameras.slice().sort(stripOrder), ...shares.filter(s => s.id !== primary.id)]
		return {
			mode: "share-strip",
			primaryId: primary.id,
			pipId: null,
			stripIds: rest.map(track => track.id),
		}
	}

	if (cameras.length === 0) {
		return { mode: "empty", primaryId: null, pipId: null, stripIds: [] }
	}

	if (cameras.length === 1) {
		return { mode: "solo", primaryId: cameras[0]!.id, pipId: null, stripIds: [] }
	}

	if (cameras.length === 2) {
		const local = cameras.find(track => track.isLocal)
		const other = cameras.find(track => !track.isLocal)
		if (local && other) {
			return { mode: "pair-pip", primaryId: other.id, pipId: local.id, stripIds: [] }
		}
	}

	const primary =
		cameras.find(track => track.isEnp) ??
		cameras.find(track => track.isLocal) ??
		cameras.slice().sort(byJoinOrder)[0]!
	return {
		mode: "primary-strip",
		primaryId: primary.id,
		pipId: null,
		stripIds: cameras
			.filter(track => track.id !== primary.id)
			.sort(stripOrder)
			.map(track => track.id),
	}
}

export type TileRect = {
	x: number
	y: number
	width: number
	height: number
	visible: boolean
	zIndex: number
}

export type CompactGeometry = {
	orientation: "portrait" | "landscape"
	rects: Record<string, TileRect>
	pageCount: number
	perPage: number
	page: number
	/** Strip area (for swipe hit-testing and the page indicator). */
	strip: { x: number; y: number; width: number; height: number } | null
}

const GAP = 8
const MIN_STRIP_TILE_W = 96
const MIN_STRIP_TILE_H = 72
const MAX_PER_PAGE = 4
const INDICATOR_H = 18
const PIP_INSET = 12
const MINI_PIP_INSET = 4
const PIP_MAX_HEIGHT_RATIO = 0.6

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value))
}

export type CompactGeometryOptions = {
	/**
	 * The stage is a small floating tile (docked panel expanded): only the primary tile and the
	 * PiP are drawn; strip tiles stay mounted but hidden so no <video> is recreated.
	 */
	mini?: boolean
}

export function computeCompactGeometry(
	layout: CompactLayout,
	size: { width: number; height: number },
	requestedPage = 0,
	options: CompactGeometryOptions = {}
): CompactGeometry {
	const W = Math.max(0, size.width)
	const H = Math.max(0, size.height)
	const orientation = W > H * 1.05 ? "landscape" : "portrait"
	const rects: Record<string, TileRect> = {}
	const stripCount = layout.stripIds.length

	if (!layout.primaryId || W === 0 || H === 0) {
		return { orientation, rects, pageCount: 0, perPage: 0, page: 0, strip: null }
	}

	if (options.mini) {
		rects[layout.primaryId] = { x: 0, y: 0, width: W, height: H, visible: true, zIndex: 1 }
		if (layout.pipId) {
			const pipW = Math.round(W * 0.38)
			const pipH = Math.round(pipW * (4 / 3))
			rects[layout.pipId] = {
				x: W - pipW - MINI_PIP_INSET,
				y: H - pipH - MINI_PIP_INSET,
				width: pipW,
				height: pipH,
				visible: true,
				zIndex: 3,
			}
		}
		layout.stripIds.forEach(id => {
			rects[id] = { x: W, y: 0, width: 0, height: 0, visible: false, zIndex: 0 }
		})
		return { orientation, rects, pageCount: 0, perPage: 0, page: 0, strip: null }
	}

	if (stripCount === 0) {
		rects[layout.primaryId] = { x: 0, y: 0, width: W, height: H, visible: true, zIndex: 1 }
		if (layout.pipId) {
			let pipW =
				orientation === "portrait" ? clamp(W * 0.3, 88, 168) : clamp(H * 0.34, 72, 168) * (4 / 3)
			let pipH = orientation === "portrait" ? pipW * (4 / 3) : pipW * (3 / 4)
			// Short stage (docked panel in peek): keep the self tile inside the stage, clear of
			// the primary tile's pin button.
			const maxPipH = H * PIP_MAX_HEIGHT_RATIO
			if (pipH > maxPipH) {
				pipW = (pipW * maxPipH) / pipH
				pipH = maxPipH
			}
			rects[layout.pipId] = {
				x: Math.round(W - pipW - PIP_INSET),
				y: Math.round(H - pipH - PIP_INSET),
				width: Math.round(pipW),
				height: Math.round(pipH),
				visible: true,
				zIndex: 3,
			}
		}
		return { orientation, rects, pageCount: 0, perPage: 0, page: 0, strip: null }
	}

	if (orientation === "portrait") {
		const perPage = clamp(Math.floor((W + GAP) / (MIN_STRIP_TILE_W + GAP)), 1, MAX_PER_PAGE)
		const pageCount = Math.ceil(stripCount / perPage)
		const page = clamp(requestedPage, 0, pageCount - 1)
		const tileW = (W - GAP * (perPage - 1)) / perPage
		const tileH = Math.round(Math.min(tileW * 1.15, H * 0.24))
		const indicatorH = pageCount > 1 ? INDICATOR_H : 0
		const primaryH = Math.max(0, H - tileH - GAP - indicatorH)
		const stripY = primaryH + GAP
		rects[layout.primaryId] = { x: 0, y: 0, width: W, height: primaryH, visible: true, zIndex: 1 }
		layout.stripIds.forEach((id, index) => {
			const tilePage = Math.floor(index / perPage)
			const slot = index % perPage
			const onPage = Math.min(perPage, stripCount - tilePage * perPage)
			const rowWidth = onPage * tileW + (onPage - 1) * GAP
			const offset = (W - rowWidth) / 2
			rects[id] = {
				x: Math.round(offset + slot * (tileW + GAP) + (tilePage - page) * (W + GAP)),
				y: Math.round(stripY),
				width: Math.round(tileW),
				height: tileH,
				visible: tilePage === page,
				zIndex: 2,
			}
		})
		return {
			orientation,
			rects,
			pageCount,
			perPage,
			page,
			strip: { x: 0, y: stripY, width: W, height: tileH + indicatorH },
		}
	}

	const indicatorH = 0
	const perPage = clamp(Math.floor((H + GAP) / (MIN_STRIP_TILE_H + GAP)), 1, MAX_PER_PAGE)
	const pageCount = Math.ceil(stripCount / perPage)
	const page = clamp(requestedPage, 0, pageCount - 1)
	const dotsW = pageCount > 1 ? INDICATOR_H : 0
	const tileH = (H - GAP * (perPage - 1) - indicatorH) / perPage
	const tileW = Math.round(Math.min(tileH * (4 / 3), W * 0.28))
	const primaryW = Math.max(0, W - tileW - GAP - dotsW)
	const stripX = primaryW + GAP
	rects[layout.primaryId] = { x: 0, y: 0, width: primaryW, height: H, visible: true, zIndex: 1 }
	layout.stripIds.forEach((id, index) => {
		const tilePage = Math.floor(index / perPage)
		const slot = index % perPage
		const onPage = Math.min(perPage, stripCount - tilePage * perPage)
		const colHeight = onPage * tileH + (onPage - 1) * GAP
		const offset = (H - colHeight) / 2
		rects[id] = {
			x: Math.round(stripX),
			y: Math.round(offset + slot * (tileH + GAP) + (tilePage - page) * (H + GAP)),
			width: tileW,
			height: Math.round(tileH),
			visible: tilePage === page,
			zIndex: 2,
		}
	})
	return {
		orientation,
		rects,
		pageCount,
		perPage,
		page,
		strip: { x: stripX, y: 0, width: tileW + dotsW, height: H },
	}
}
