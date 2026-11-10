"use client"

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react"

import {
	clampDocumentZoom,
	scaleFromPinch,
	scaleFromWheelStep,
	touchDistance,
} from "./document-zoom.js"

export type ZoomScaleChange = (scale: number, anchorClient?: { x: number; y: number }) => void

type UseDocumentZoomGesturesOptions = {
	containerRef: RefObject<HTMLElement | null>
	scale: number
	onScaleChange: ZoomScaleChange
	/** When true, two-finger pans/scrolls are suppressed while pinching. */
	enabled?: boolean
	/**
	 * Re-bind listeners when the container node is swapped (e.g. mobile shell
	 * vs desktop pane share one ref but different DOM elements).
	 */
	remountKey?: string | number | boolean
}

/**
 * Pinch-to-zoom (touch) and ctrl/meta+wheel zoom on a document scroll container.
 *
 * Attaches non-React listeners so `preventDefault` works on `touchmove`
 * (`passive: false`). Exposes `isPinchingRef` so field drag handlers can ignore
 * a second finger that would otherwise steer a placement. Passes the gesture
 * midpoint so callers can keep that point glued in the scrollport.
 */
export function useDocumentZoomGestures({
	containerRef,
	scale,
	onScaleChange,
	enabled = true,
	remountKey,
}: UseDocumentZoomGesturesOptions): { isPinchingRef: RefObject<boolean> } {
	const scaleRef = useRef(scale)
	const onScaleChangeRef = useRef(onScaleChange)
	const isPinchingRef = useRef(false)
	const pinchStartDistanceRef = useRef(0)
	const pinchStartScaleRef = useRef(1)

	useEffect(() => {
		scaleRef.current = scale
	}, [scale])

	useEffect(() => {
		onScaleChangeRef.current = onScaleChange
	}, [onScaleChange])

	// Layout effect: the mobile/desktop shells swap the node behind the same
	// ref, so we must bind after that commit — a plain effect can still see null.
	useLayoutEffect(() => {
		const node = containerRef.current
		if (!node || !enabled) return

		const endPinch = () => {
			isPinchingRef.current = false
			pinchStartDistanceRef.current = 0
		}

		const onTouchStart = (event: TouchEvent) => {
			if (event.touches.length !== 2) {
				if (event.touches.length < 2) endPinch()
				return
			}
			const a = event.touches.item(0)
			const b = event.touches.item(1)
			if (!a || !b) return
			isPinchingRef.current = true
			pinchStartDistanceRef.current = touchDistance(a, b)
			pinchStartScaleRef.current = scaleRef.current
		}

		const onTouchMove = (event: TouchEvent) => {
			if (!isPinchingRef.current || event.touches.length !== 2) return
			const a = event.touches.item(0)
			const b = event.touches.item(1)
			if (!a || !b) return
			event.preventDefault()
			const next = scaleFromPinch({
				startScale: pinchStartScaleRef.current,
				startDistance: pinchStartDistanceRef.current,
				currentDistance: touchDistance(a, b),
			})
			if (next === null) return
			if (Math.abs(next - scaleRef.current) < 0.005) return
			onScaleChangeRef.current(next, {
				x: (a.clientX + b.clientX) / 2,
				y: (a.clientY + b.clientY) / 2,
			})
		}

		const onTouchEnd = (event: TouchEvent) => {
			if (event.touches.length < 2) endPinch()
		}

		const onWheel = (event: WheelEvent) => {
			if (!(event.ctrlKey || event.metaKey)) return
			event.preventDefault()
			const next = scaleFromWheelStep({
				scale: scaleRef.current,
				deltaY: event.deltaY,
				// Pixel-mode trackpads send small deltas; notch-scale still feels OK.
				stepRatio: event.deltaMode === 0 ? 0.04 : 0.1,
			})
			onScaleChangeRef.current(clampDocumentZoom(next), {
				x: event.clientX,
				y: event.clientY,
			})
		}

		node.addEventListener("touchstart", onTouchStart, { passive: true })
		node.addEventListener("touchmove", onTouchMove, { passive: false })
		node.addEventListener("touchend", onTouchEnd)
		node.addEventListener("touchcancel", onTouchEnd)
		node.addEventListener("wheel", onWheel, { passive: false })

		return () => {
			node.removeEventListener("touchstart", onTouchStart)
			node.removeEventListener("touchmove", onTouchMove)
			node.removeEventListener("touchend", onTouchEnd)
			node.removeEventListener("touchcancel", onTouchEnd)
			node.removeEventListener("wheel", onWheel)
			endPinch()
		}
	}, [containerRef, enabled, remountKey])

	return { isPinchingRef }
}
