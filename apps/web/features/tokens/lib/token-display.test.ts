import { describe, expect, it } from "vitest"

import { hasInsufficientSessionQredits } from "./token-display"

describe("hasInsufficientSessionQredits", () => {
	it("flags a prepaid shortfall", () => {
		expect(hasInsufficientSessionQredits({ totalTokens: 5, availableTokens: 2 })).toBe(true)
		expect(hasInsufficientSessionQredits({ totalTokens: 2, availableTokens: 5 })).toBe(false)
	})

	it("never blocks an active postpaid ENP", () => {
		expect(
			hasInsufficientSessionQredits({ totalTokens: 5, availableTokens: 0, postpaidActive: true })
		).toBe(false)
	})

	it("treats a suspended postpaid ENP like prepaid", () => {
		expect(
			hasInsufficientSessionQredits({ totalTokens: 5, availableTokens: 0, postpaidActive: false })
		).toBe(true)
	})
})
