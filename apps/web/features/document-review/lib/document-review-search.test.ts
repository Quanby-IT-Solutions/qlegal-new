import { describe, expect, it } from "vitest"

import { matchesDocumentReviewSearch } from "./document-review-search"

const request = {
	title: "Deed Of Absolute Sale",
	clientName: "Joshua Córda",
	clientEmail: "joshua@example.com",
	enpName: null,
	files: [{ displayName: "deed-of-absolute-sale.pdf", documentType: "Acknowledgment" }],
}

describe("matchesDocumentReviewSearch", () => {
	it("matches everything when the query is blank", () => {
		expect(matchesDocumentReviewSearch(request, "   ")).toBe(true)
	})

	it("finds words across the title, client and files, ignoring case and accents", () => {
		expect(matchesDocumentReviewSearch(request, "corda DEED")).toBe(true)
		expect(matchesDocumentReviewSearch(request, "acknowledgment")).toBe(true)
		expect(matchesDocumentReviewSearch(request, "sale.pdf")).toBe(true)
		expect(matchesDocumentReviewSearch(request, "joshua@example")).toBe(true)
	})

	it("requires every word to match", () => {
		expect(matchesDocumentReviewSearch(request, "corda affidavit")).toBe(false)
	})
})
