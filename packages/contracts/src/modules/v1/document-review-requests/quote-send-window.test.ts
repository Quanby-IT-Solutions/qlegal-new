import { describe, expect, it } from "vitest"

import {
	DOCUMENT_REVIEW_MARKETPLACE_OFFER_WINDOW_MS,
	DOCUMENT_REVIEW_QUOTE_SEND_WINDOW_MS,
	documentReviewQuoteSendExpiresAt,
} from "./document-review-requests.schema.js"

describe("document review quote-send window", () => {
	it("is 30 minutes", () => {
		expect(DOCUMENT_REVIEW_QUOTE_SEND_WINDOW_MS).toBe(30 * 60 * 1000)
		expect(DOCUMENT_REVIEW_MARKETPLACE_OFFER_WINDOW_MS).toBe(DOCUMENT_REVIEW_QUOTE_SEND_WINDOW_MS)
	})

	it("computes an absolute deadline from a start time", () => {
		const from = new Date("2026-11-08T04:00:00.000Z")
		expect(documentReviewQuoteSendExpiresAt(from).toISOString()).toBe("2026-11-08T04:30:00.000Z")
	})
})
