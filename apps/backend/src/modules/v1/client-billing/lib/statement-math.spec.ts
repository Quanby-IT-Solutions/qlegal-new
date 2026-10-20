import { arrangementTotalPhp, PLATFORM_DUE_PHP } from "./statement-math"

describe("billing statement math", () => {
	it("keeps the platform amount due at ₱0", () => {
		expect(PLATFORM_DUE_PHP).toBe(0)
		expect(arrangementTotalPhp([1500, 500])).toBe(2000)
	})
})
