import { describe, expect, it } from "vitest"

import { bookNotarizationTour } from "./book-notarization-tour"
import { tourAnchors } from "./tour-ids"

describe("bookNotarizationTour", () => {
	it("visits the dropzone before notarization mode and keeps the anchor ids", () => {
		const dialogSteps = bookNotarizationTour.steps.slice(2)
		expect(dialogSteps.map(step => step.selector)).toEqual([
			`#${tourAnchors.documentUpload}`,
			`#${tourAnchors.notarizationMode}`,
			`#${tourAnchors.submitUpload}`,
		])
		expect(bookNotarizationTour.steps).toHaveLength(5)
	})
})
