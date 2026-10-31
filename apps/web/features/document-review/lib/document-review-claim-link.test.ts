import { describe, expect, it } from "vitest"

import {
	buildDocumentReviewClaimAndQuotePath,
	buildDocumentReviewClaimAndQuoteUrl,
	documentReviewClaimAndQuoteRequested,
	documentReviewClaimTokenFrom,
} from "./document-review-claim-link"

describe("document-review-claim-link", () => {
	it("points share links at Available Documents", () => {
		expect(buildDocumentReviewClaimAndQuotePath("abc-123")).toBe(
			"/available-documents?review=abc-123"
		)
	})

	it("builds absolute URL when origin is provided", () => {
		expect(buildDocumentReviewClaimAndQuoteUrl("abc-123", "https://qlegal.example.com/")).toBe(
			"https://qlegal.example.com/available-documents?review=abc-123"
		)
	})

	it("keeps the review id when an old claim token is passed", () => {
		expect(buildDocumentReviewClaimAndQuotePath("abc-123", "tok 1")).toBe(
			"/available-documents?review=abc-123"
		)
		expect(buildDocumentReviewClaimAndQuoteUrl("abc-123", "https://qlegal.example.com", "t")).toBe(
			"https://qlegal.example.com/available-documents?review=abc-123"
		)
	})

	it("reads the claim token back from the URL", () => {
		expect(documentReviewClaimTokenFrom(new URLSearchParams("claimToken=tok%201"))).toBe("tok 1")
		expect(documentReviewClaimTokenFrom(new URLSearchParams("claimAndQuote=1"))).toBeUndefined()
		expect(documentReviewClaimTokenFrom(null)).toBeUndefined()
	})

	it("detects claimAndQuote query flag", () => {
		expect(documentReviewClaimAndQuoteRequested(new URLSearchParams("claimAndQuote=1"))).toBe(true)
		expect(documentReviewClaimAndQuoteRequested(new URLSearchParams("claimAndQuote=true"))).toBe(
			true
		)
		expect(documentReviewClaimAndQuoteRequested(new URLSearchParams("claimAndQuote=0"))).toBe(false)
		expect(documentReviewClaimAndQuoteRequested(null)).toBe(false)
	})
})
