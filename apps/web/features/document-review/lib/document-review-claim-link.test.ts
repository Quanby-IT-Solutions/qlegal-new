import { describe, expect, it } from "vitest"

import {
	buildDocumentReviewClaimAndQuotePath,
	buildDocumentReviewClaimAndQuoteUrl,
	DOCUMENT_REVIEW_CLAIM_AND_QUOTE_PARAM,
	documentReviewClaimAndQuoteRequested,
	documentReviewClaimTokenFrom,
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

	it("embeds the claim token so the chosen notary can claim through a deck reservation", () => {
		expect(buildDocumentReviewClaimAndQuotePath("abc-123", "tok 1")).toBe(
			"/upload-document/abc-123?claimAndQuote=1&claimToken=tok%201"
		)
		expect(buildDocumentReviewClaimAndQuoteUrl("abc-123", "https://qlegal.example.com", "t")).toBe(
			"https://qlegal.example.com/upload-document/abc-123?claimAndQuote=1&claimToken=t"
		)
		// Old tokenless links keep working unchanged.
		expect(buildDocumentReviewClaimAndQuotePath("abc-123")).toBe(
			"/upload-document/abc-123?claimAndQuote=1"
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
