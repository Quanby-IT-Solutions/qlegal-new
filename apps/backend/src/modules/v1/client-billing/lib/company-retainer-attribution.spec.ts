import { describe, expect, it } from "@jest/globals"

import { retainerPoolCoversAmount, retainerPoolRemainingPhp } from "./retainer-pool"

describe("company retainer pool attribution", () => {
	it("shared company pool covers successive client draws until exhausted", () => {
		const monthly = 20_000
		let used = 0

		const draw = (amount: number) => {
			expect(retainerPoolCoversAmount(monthly, used, amount)).toBe(true)
			used += amount
			return retainerPoolRemainingPhp(monthly, used)
		}

		expect(draw(5_000)).toBe(15_000) // client A
		expect(draw(7_500)).toBe(7_500) // client B
		expect(retainerPoolCoversAmount(monthly, used, 7_501)).toBe(false)
		expect(draw(7_500)).toBe(0) // client C finishes the pool
	})
})
