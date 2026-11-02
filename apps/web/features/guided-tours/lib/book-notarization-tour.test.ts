import { describe, expect, it } from "vitest"

import { bookNotarizationTour } from "./book-notarization-tour"
import {
	tourAnchors,
	UPLOAD_DETAILS_TOUR_STEP_INDEX,
	UPLOAD_FORM_TOUR_STEP_INDEX,
} from "./tour-ids"

describe("bookNotarizationTour", () => {
	it("visits the dropzone, then document details, then submit, and keeps the anchor ids", () => {
		const dialogSteps = bookNotarizationTour.steps.slice(2)
		expect(dialogSteps.map(step => step.selector)).toEqual([
			`#${tourAnchors.documentUpload}`,
			`#${tourAnchors.documentDetails}`,
			`#${tourAnchors.submitUpload}`,
		])
		expect(bookNotarizationTour.steps).toHaveLength(5)
	})

	it("opens the upload dialog on the dropzone step", () => {
		expect(bookNotarizationTour.steps[UPLOAD_FORM_TOUR_STEP_INDEX]?.selector).toBe(
			`#${tourAnchors.documentUpload}`
		)
	})

	it("reaches document details on Step 2, right after the dropzone", () => {
		expect(UPLOAD_DETAILS_TOUR_STEP_INDEX).toBe(UPLOAD_FORM_TOUR_STEP_INDEX + 1)
		expect(bookNotarizationTour.steps[UPLOAD_DETAILS_TOUR_STEP_INDEX]?.selector).toBe(
			`#${tourAnchors.documentDetails}`
		)
	})

	it("points every step at a known anchor", () => {
		const known = new Set(Object.values(tourAnchors).map(id => `#${id}`))
		for (const step of bookNotarizationTour.steps) expect(known.has(step.selector ?? "")).toBe(true)
	})
})
