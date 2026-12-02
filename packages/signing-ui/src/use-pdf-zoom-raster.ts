"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react"

import {
	applyZoomScrollAnchor,
	clampDocumentZoom,
	rasterScaleForVisual,
	shouldCommitZoomRaster,
	ZOOM_RASTER_SETTLE_MS,
} from "./document-zoom.js"

export type PdfZoomLayerId = "A" | "B"

export type UsePdfZoomRasterOptions = {
	/** Scroll container — used to pin zoom toward the cursor / pinch midpoint. */
	containerRef?: RefObject<HTMLElement | null>
	/** How many Page back-buffers must report ready before we swap. */
	pageCount?: number
	initialVisual?: number
}

export type UsePdfZoomRasterResult = {
	/** Live on-screen zoom (CSS). */
	visualScale: number
	/** Raster scale on the visible dual-buffer layer. */
	shownRasterScale: number
	/** CSS scale factor: visual / shownRaster. */
	liveRatio: number
	/** Which buffer is painted on top. */
	frontLayer: PdfZoomLayerId
	/** Layer A react-pdf scale. */
	scaleA: number
	/** Layer B react-pdf scale; null until first back-buffer paint is requested. */
	scaleB: number | null
	/** Set live zoom; optional client point anchors scroll. */
	setVisualScale: (next: number, anchorClient?: { x: number; y: number }) => void
	/**
	 * FIT / document-load: jump visual + rebuild the hidden buffer immediately,
	 * then promote when every page's back buffer reports `onRenderSuccess`.
	 */
	commitFit: (visual: number) => void
	/** Call from each page's hidden layer Page `onRenderSuccess`. */
	onBackBufferRenderSuccess: (layer: PdfZoomLayerId, pageNumber: number) => void
}

/**
 * Dual-buffer PDF zoom: CSS-scale the front raster while pinch/± run; after
 * settle, paint a sharper back buffer and swap without blanking the front.
 */
export function usePdfZoomRaster(options: UsePdfZoomRasterOptions = {}): UsePdfZoomRasterResult {
	const { containerRef, pageCount = 1, initialVisual = 1 } = options
	const start = clampDocumentZoom(initialVisual)
	const startRaster = rasterScaleForVisual(start)

	const [visualScale, setVisualScaleState] = useState(start)
	const [frontLayer, setFrontLayer] = useState<PdfZoomLayerId>("A")
	const [scaleA, setScaleA] = useState(startRaster)
	const [scaleB, setScaleB] = useState<number | null>(null)

	const visualRef = useRef(visualScale)
	visualRef.current = visualScale
	const frontRef = useRef(frontLayer)
	frontRef.current = frontLayer
	const scaleARef = useRef(scaleA)
	scaleARef.current = scaleA
	const scaleBRef = useRef(scaleB)
	scaleBRef.current = scaleB
	const pageCountRef = useRef(pageCount)
	pageCountRef.current = pageCount

	const buildingLayerRef = useRef<PdfZoomLayerId | null>(null)
	const readyPagesRef = useRef(new Set<number>())

	const zoomAnchorRef = useRef<{
		fromScale: number
		clientX: number
		clientY: number
	} | null>(null)

	const shownRasterScale = frontLayer === "A" ? scaleA : (scaleB ?? scaleA)
	const liveRatio = shownRasterScale > 0 ? visualScale / shownRasterScale : 1

	const shownRasterRef = useRef(shownRasterScale)
	shownRasterRef.current = shownRasterScale

	const queueBackBuffer = useCallback((targetRaster: number) => {
		const front = frontRef.current
		const current = front === "A" ? scaleARef.current : (scaleBRef.current ?? scaleARef.current)
		if (!shouldCommitZoomRaster(targetRaster, current)) return

		const building: PdfZoomLayerId = front === "A" ? "B" : "A"
		buildingLayerRef.current = building
		readyPagesRef.current = new Set()

		if (building === "B") {
			setScaleB(targetRaster)
		} else {
			setScaleA(targetRaster)
		}
	}, [])

	const setVisualScale = useCallback(
		(next: number, anchorClient?: { x: number; y: number }) => {
			const clamped = clampDocumentZoom(next)
			if (anchorClient && containerRef?.current) {
				zoomAnchorRef.current = {
					fromScale: visualRef.current,
					clientX: anchorClient.x,
					clientY: anchorClient.y,
				}
			}
			setVisualScaleState(clamped)
		},
		[containerRef]
	)

	useLayoutEffect(() => {
		const anchor = zoomAnchorRef.current
		const container = containerRef?.current
		zoomAnchorRef.current = null
		if (!anchor || !container) return
		applyZoomScrollAnchor({
			container,
			fromScale: anchor.fromScale,
			toScale: visualScale,
			anchorClientX: anchor.clientX,
			anchorClientY: anchor.clientY,
		})
	}, [visualScale, containerRef])

	useEffect(() => {
		const target = rasterScaleForVisual(visualScale)
		if (!shouldCommitZoomRaster(target, shownRasterRef.current)) return
		const timer = window.setTimeout(() => queueBackBuffer(target), ZOOM_RASTER_SETTLE_MS)
		return () => window.clearTimeout(timer)
	}, [visualScale, queueBackBuffer])

	const commitFit = useCallback(
		(visual: number) => {
			const clamped = clampDocumentZoom(visual)
			const target = rasterScaleForVisual(clamped)
			setVisualScaleState(clamped)
			const front = frontRef.current
			const current = front === "A" ? scaleARef.current : (scaleBRef.current ?? scaleARef.current)
			if (!shouldCommitZoomRaster(target, current)) {
				if (front === "A") setScaleA(target)
				else setScaleB(target)
				return
			}
			queueBackBuffer(target)
		},
		[queueBackBuffer]
	)

	const onBackBufferRenderSuccess = useCallback((layer: PdfZoomLayerId, pageNumber: number) => {
		if (buildingLayerRef.current !== layer) return
		readyPagesRef.current.add(pageNumber)
		const need = Math.max(pageCountRef.current, 1)
		if (readyPagesRef.current.size < need) return
		buildingLayerRef.current = null
		readyPagesRef.current = new Set()
		setFrontLayer(layer)
	}, [])

	return {
		visualScale,
		shownRasterScale,
		liveRatio,
		frontLayer,
		scaleA,
		scaleB,
		setVisualScale,
		commitFit,
		onBackBufferRenderSuccess,
	}
}
