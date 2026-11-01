import { describe, expect, it } from "vitest"

import { bookNotarizationTour } from "./book-notarization-tour"
import { tourAnchors, UPLOAD_FORM_TOUR_STEP_INDEX } from "./tour-ids"

describe("bookNotarizationTour", () => {
	it("visits the party step, then the dropzone before notarization mode, and keeps the anchor ids", () => {
		const dialogSteps = bookNotarizationTour.steps.slice(2)
		expect(dialogSteps.map(step => step.selector)).toEqual([
			`#${tourAnchors.uploadPartyStructure}`,
			`#${tourAnchors.documentUpload}`,
			`#${tourAnchors.notarizationMode}`,
			`#${tourAnchors.submitUpload}`,
		])
		expect(bookNotarizationTour.steps).toHaveLength(6)
	})

	it("opens the upload dialog on the party step", () => {
		expect(bookNotarizationTour.steps[UPLOAD_FORM_TOUR_STEP_INDEX]?.selector).toBe(
			`#${tourAnchors.uploadPartyStructure}`
		)
	})
})
