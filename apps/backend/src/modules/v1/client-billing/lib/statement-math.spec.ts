import { retainerPoolCoversAmount, retainerPoolRemainingPhp } from "./retainer-pool"
import { arrangementTotalPhp, PLATFORM_DUE_PHP } from "./statement-math"

describe("billing statement math", () => {
	it("keeps the platform amount due at ₱0", () => {
		expect(PLATFORM_DUE_PHP).toBe(0)
		expect(arrangementTotalPhp([1500, 500])).toBe(2000)
	})

	it("includes the monthly retainer charge and excludes usage draws from arrangement totals", () => {
		const lines = [
			{ kind: "charge", amountPhp: 10_000 },
			{ kind: "retainer_usage", amountPhp: 1_500 },
			{ kind: "retainer_usage", amountPhp: 800 },
			{ kind: "charge", amountPhp: 2_000 },
		]
		const forStatement = lines
			.filter(line => line.kind === "charge")
			.map(line => line.amountPhp)
		expect(arrangementTotalPhp(forStatement)).toBe(12_000)
	})
})

describe("retainerPoolRemainingPhp", () => {
	it("computes remaining after draws", () => {
		expect(retainerPoolRemainingPhp(10_000, 0)).toBe(10_000)
		expect(retainerPoolRemainingPhp(10_000, 2_800)).toBe(7_200)
		expect(retainerPoolRemainingPhp(10_000, 10_000)).toBe(0)
		expect(retainerPoolRemainingPhp(10_000, 12_000)).toBe(0)
	})

	it("blocks draws that exceed remaining", () => {
		expect(retainerPoolCoversAmount(10_000, 9_500, 500)).toBe(true)
		expect(retainerPoolCoversAmount(10_000, 9_500, 501)).toBe(false)
		expect(retainerPoolCoversAmount(10_000, 0, 0)).toBe(false)
		expect(retainerPoolCoversAmount(10_000, 0, 10_000)).toBe(true)
	})
})
