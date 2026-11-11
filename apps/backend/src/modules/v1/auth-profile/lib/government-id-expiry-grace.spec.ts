import {
	GOVERNMENT_ID_EXPIRY_GRACE_PERIOD_DAYS_DEFAULT,
	governmentIdExpiryGracePeriodDays,
	governmentIdGraceDaysForRole,
} from "./government-id-expiry-grace"

describe("governmentIdExpiryGracePeriodDays", () => {
	it("defaults to 3 Manila days when the env var is unset", () => {
		expect(governmentIdExpiryGracePeriodDays(undefined)).toBe(
			GOVERNMENT_ID_EXPIRY_GRACE_PERIOD_DAYS_DEFAULT
		)
		expect(governmentIdExpiryGracePeriodDays("")).toBe(3)
	})

	it("reads one configured integer", () => {
		expect(governmentIdExpiryGracePeriodDays("0")).toBe(0)
		expect(governmentIdExpiryGracePeriodDays("5")).toBe(5)
	})

	it("gives clients the configured grace and ENPs none", () => {
		expect(governmentIdGraceDaysForRole("client")).toBe(governmentIdExpiryGracePeriodDays())
		expect(governmentIdGraceDaysForRole("enp")).toBe(0)
	})

	it("falls back to the default when the value is not a usable day count", () => {
		expect(governmentIdExpiryGracePeriodDays("3.5")).toBe(3)
		expect(governmentIdExpiryGracePeriodDays("-1")).toBe(3)
		expect(governmentIdExpiryGracePeriodDays("nope")).toBe(3)
	})
})
