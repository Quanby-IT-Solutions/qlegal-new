import { describe, expect, it } from "vitest"

import { postpaidUsageHref } from "./postpaid-display"

describe("postpaidUsageHref", () => {
	it("links to the current period without a statement id", () => {
		expect(postpaidUsageHref()).toBe("/tokens/usage")
	})

	it("links to a statement's usage", () => {
		expect(postpaidUsageHref("st 1")).toBe("/tokens/usage?statementId=st%201")
	})

	it("links to a free-usage period key", () => {
		expect(postpaidUsageHref(null, "2026-10")).toBe("/tokens/usage?periodKey=2026-10")
	})

	it("supports the firm-admin usage base path", () => {
		expect(postpaidUsageHref("st-1", null, "/admin/tokens/usage")).toBe(
			"/admin/tokens/usage?statementId=st-1"
		)
	})
})
