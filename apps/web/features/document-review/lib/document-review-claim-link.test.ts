import { describe, expect, it } from "vitest"

import {
	buildDocumentReviewClaimAndQuotePath,
	buildDocumentReviewClaimAndQuoteUrl,
	DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM,
	documentReviewClaimAndQuoteRequested,
} from "./document-review-claim-link"

describe("document-review-claim-link", () => {
	it("builds path with claimAndQuote flag", () => {
		expect(buildDocumentReviewClaimAndQuotePath("abc-123")).toBe(
			`/upload-document/abc-123?${DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM}=1`
		)
	})

	it("builds absolute URL when origin is provided", () => {
		expect(buildDocumentReviewClaimAndQuoteUrl("abc-123", "https://qlegal.example.com/")).toBe(
			"https://qlegal.example.com/upload-document/abc-123?claimAndQuote=1"
		)
	})

	it("detects claimAndQuote query flag", () => {
		expect(documentReviewClaimAndQuoteRequested(new URLSearchParams("claimAndQuote=1"))).toBe(true)
		expect(documentReviewClaimAndQuoteRequested(new URLSearchParams("claimAndQuote=true"))).toBe(
			true
		)
		expect(documentReviewClaimAndQuoteRequested(new URLSearchParams("claimAndQuote=0"))).toBe(
			false
		)
		expect(documentReviewClaimAndQuoteRequested(null)).toBe(false)
	})
})
