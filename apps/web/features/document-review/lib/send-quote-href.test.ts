import { describe, expect, it } from "vitest"

import { reviewRequestDetailHref, sendQuoteHref } from "./send-quote-href"

describe("sendQuoteHref", () => {
	it("points at the Send quote page under the request", () => {
		expect(sendQuoteHref("req-1")).toBe("/upload-document/req-1/send-quote")
		expect(reviewRequestDetailHref("req-1")).toBe("/upload-document/req-1")
	})

	it("encodes the id", () => {
		expect(sendQuoteHref("a/b")).toBe("/upload-document/a%2Fb/send-quote")
	})
})
