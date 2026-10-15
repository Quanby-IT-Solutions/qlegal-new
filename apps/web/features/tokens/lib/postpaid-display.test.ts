import { describe, expect, it } from "vitest"

import { postpaidUsageHref } from "./postpaid-display"

describe("postpaidUsageHref", () => {
	it("links to the current period without a statement id", () => {
		expect(postpaidUsageHref()).toBe("/tokens/usage")
	})

	it("links to a statement's usage", () => {
		expect(postpaidUsageHref("st 1")).toBe("/tokens/usage?statementId=st%201")
	})
})
