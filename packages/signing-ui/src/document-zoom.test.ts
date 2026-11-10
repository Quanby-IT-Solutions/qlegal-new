import { describe, expect, it } from "vitest"

import {
	applyZoomScrollAnchor,
	clampDocumentZoom,
	DOCUMENT_ZOOM_MAX,
	DOCUMENT_ZOOM_MIN,
	DOCUMENT_ZOOM_RASTER_MAX,
	nearestZoomVisualBand,
	rasterScaleForVisual,
	scaleFromPinch,
	scaleFromWheelStep,
	shouldCommitZoomRaster,
	touchDistance,
	zoomDriftRatio,
} from "./document-zoom.js"

describe("clampDocumentZoom", () => {
	it("keeps values inside the advertised range", () => {
		expect(clampDocumentZoom(1)).toBe(1)
		expect(clampDocumentZoom(0.1)).toBe(DOCUMENT_ZOOM_MIN)
		expect(clampDocumentZoom(9)).toBe(DOCUMENT_ZOOM_MAX)
		expect(clampDocumentZoom(Number.NaN)).toBe(1)
	})
})

describe("touchDistance", () => {
	it("measures the span between two fingers", () => {
		expect(touchDistance({ clientX: 0, clientY: 0 }, { clientX: 3, clientY: 4 })).toBe(5)
	})
})

describe("scaleFromPinch", () => {
	it("scales proportionally to the finger span", () => {
		expect(scaleFromPinch({ startScale: 1, startDistance: 100, currentDistance: 150 })).toBeCloseTo(
			1.5
		)
	})

	it("returns null when the baseline span is unusable", () => {
		expect(scaleFromPinch({ startScale: 1, startDistance: 0, currentDistance: 100 })).toBeNull()
	})

	it("clamps to the zoom ceiling", () => {
		expect(scaleFromPinch({ startScale: 2, startDistance: 100, currentDistance: 400 })).toBe(
			DOCUMENT_ZOOM_MAX
		)
	})
})

describe("scaleFromWheelStep", () => {
	it("zooms out on positive deltaY and in on negative", () => {
		expect(scaleFromWheelStep({ scale: 1, deltaY: 100 })).toBeCloseTo(0.9)
		expect(scaleFromWheelStep({ scale: 1, deltaY: -100 })).toBeCloseTo(1.1)
	})
})

describe("nearestZoomVisualBand", () => {
	it("snaps to the closest hysteresis band", () => {
		expect(nearestZoomVisualBand(1.05)).toBe(1)
		expect(nearestZoomVisualBand(1.4)).toBe(1.5)
		expect(nearestZoomVisualBand(2.9)).toBe(3)
	})
})

describe("rasterScaleForVisual", () => {
	it("applies DPR and caps the raster", () => {
		expect(rasterScaleForVisual(1, 1)).toBe(1)
		expect(rasterScaleForVisual(1, 2)).toBe(2)
		expect(rasterScaleForVisual(3, 2)).toBe(DOCUMENT_ZOOM_RASTER_MAX)
	})
})

describe("shouldCommitZoomRaster", () => {
	it("ignores tiny drift and fires past the threshold", () => {
		expect(shouldCommitZoomRaster(1.05, 1)).toBe(false)
		expect(zoomDriftRatio(1.2, 1)).toBeCloseTo(0.2)
		expect(shouldCommitZoomRaster(1.2, 1)).toBe(true)
	})
})

describe("applyZoomScrollAnchor", () => {
	it("keeps the anchor point under the cursor after a scale jump", () => {
		const container = {
			scrollLeft: 100,
			scrollTop: 50,
			getBoundingClientRect: () => ({ left: 0, top: 0, right: 400, bottom: 400 }),
		} as HTMLElement

		applyZoomScrollAnchor({
			container,
			fromScale: 1,
			toScale: 2,
			anchorClientX: 100,
			anchorClientY: 80,
		})

		// (scroll + anchor) * ratio - anchor
		expect(container.scrollLeft).toBe(300) // (100+100)*2 - 100
		expect(container.scrollTop).toBe(180) // (50+80)*2 - 80
	})
})
