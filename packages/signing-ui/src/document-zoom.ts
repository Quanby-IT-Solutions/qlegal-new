/** Floor shared by the zoom buttons and gesture handlers. */
export const DOCUMENT_ZOOM_MIN = 0.5
/** Ceiling shared by the zoom buttons and gesture handlers. */
export const DOCUMENT_ZOOM_MAX = 3
/** Hard cap on react-pdf raster scale (visual × DPR) to bound GPU memory. */
export const DOCUMENT_ZOOM_RASTER_MAX = 4
/** Re-rasterize when |target − current| / current exceeds this. */
export const ZOOM_RASTER_DRIFT_THRESHOLD = 0.12
/** Wait this long after the last visual zoom tick before painting a sharper layer. */
export const ZOOM_RASTER_SETTLE_MS = 200
/**
 * Visual zoom bands — settle commits snap to the nearest band so tiny ±
 * nudges do not thrash react-pdf.
 */
export const ZOOM_VISUAL_BANDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3] as const

export function clampDocumentZoom(scale: number): number {
	if (!Number.isFinite(scale)) return 1
	return Math.min(DOCUMENT_ZOOM_MAX, Math.max(DOCUMENT_ZOOM_MIN, scale))
}

/** Device pixel ratio for raster headroom, capped so phones do not OOM. */
export function zoomDevicePixelRatio(
	dpr: number = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1
): number {
	if (!Number.isFinite(dpr) || dpr <= 0) return 1
	return Math.min(dpr, 2)
}

/** Nearest band for a live visual scale (hysteresis / fewer raster paints). */
export function nearestZoomVisualBand(visual: number): number {
	const clamped = clampDocumentZoom(visual)
	let best: (typeof ZOOM_VISUAL_BANDS)[number] = ZOOM_VISUAL_BANDS[0]
	let bestDist = Math.abs(clamped - best)
	for (const band of ZOOM_VISUAL_BANDS) {
		const dist = Math.abs(clamped - band)
		if (dist < bestDist) {
			best = band
			bestDist = dist
		}
	}
	return best
}

/** react-pdf `scale` for a given on-screen visual zoom. */
export function rasterScaleForVisual(visual: number, dpr: number = zoomDevicePixelRatio()): number {
	const band = nearestZoomVisualBand(visual)
	return Math.min(DOCUMENT_ZOOM_RASTER_MAX, band * zoomDevicePixelRatio(dpr))
}

/** Relative drift between a desired raster and the one currently shown. */
export function zoomDriftRatio(target: number, current: number): number {
	const denom = Math.max(Math.abs(current), 0.05)
	return Math.abs(target - current) / denom
}

export function shouldCommitZoomRaster(
	target: number,
	current: number,
	threshold: number = ZOOM_RASTER_DRIFT_THRESHOLD
): boolean {
	if (!Number.isFinite(target) || !Number.isFinite(current)) return false
	if (Math.abs(target - current) < 0.02) return false
	return zoomDriftRatio(target, current) >= threshold
}

/**
 * Keep the point under the cursor/pinch centered in the scrollport after zoom.
 *
 * `anchor` is the offset of that point inside the scroll container's client box
 * (not including scroll). Mutates `scrollLeft` / `scrollTop` on `container`.
 */
export function applyZoomScrollAnchor(input: {
	container: HTMLElement
	fromScale: number
	toScale: number
	anchorClientX: number
	anchorClientY: number
}): void {
	const { container, fromScale, toScale, anchorClientX, anchorClientY } = input
	if (!(toScale > 0) || !(fromScale > 0) || Math.abs(toScale - fromScale) < 1e-6) {
		return
	}
	const ratio = toScale / fromScale
	const rect = container.getBoundingClientRect()
	const x = anchorClientX - rect.left
	const y = anchorClientY - rect.top
	container.scrollLeft = (container.scrollLeft + x) * ratio - x
	container.scrollTop = (container.scrollTop + y) * ratio - y
}

/** Euclidean distance between two touch points. */
export function touchDistance(
	a: Pick<Touch, "clientX" | "clientY">,
	b: Pick<Touch, "clientX" | "clientY">
): number {
	const dx = a.clientX - b.clientX
	const dy = a.clientY - b.clientY
	return Math.hypot(dx, dy)
}

/**
 * Next zoom from a pinch: `startScale * (currentDistance / startDistance)`.
 *
 * Returns the clamped scale, or `null` when the gesture has no usable baseline
 * (zero start distance — two fingers stacked — so we leave zoom alone).
 */
export function scaleFromPinch(input: {
	startScale: number
	startDistance: number
	currentDistance: number
}): number | null {
	const { startScale, startDistance, currentDistance } = input
	if (startDistance <= 0 || currentDistance <= 0) return null
	return clampDocumentZoom(startScale * (currentDistance / startDistance))
}

/**
 * Next zoom from a wheel/trackpad step.
 *
 * Ctrl/meta+wheel is the browser's "zoom" gesture on trackpads; without a
 * modifier we leave scrolling alone. Positive `deltaY` zooms out.
 */
export function scaleFromWheelStep(input: {
	scale: number
	deltaY: number
	/** Multiplier per notch; defaults to 10% of current scale. */
	stepRatio?: number
}): number {
	const { scale, deltaY, stepRatio = 0.1 } = input
	const direction = deltaY > 0 ? -1 : 1
	return clampDocumentZoom(scale * (1 + direction * stepRatio))
}
