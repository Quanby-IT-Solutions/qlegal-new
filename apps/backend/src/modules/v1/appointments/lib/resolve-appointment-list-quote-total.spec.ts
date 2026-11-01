import { resolveAppointmentListQuoteTotalPhp } from "./resolve-appointment-list-quote-total"

describe("resolveAppointmentListQuoteTotalPhp", () => {
	it("uses document fees when present", () => {
		expect(
			resolveAppointmentListQuoteTotalPhp({ docsFeePhp: 600, reviewQuoteFeePhp: 50 })
		).toBe(600)
	})

	it("falls back to the review quote fee when document fees are zero", () => {
		expect(resolveAppointmentListQuoteTotalPhp({ docsFeePhp: 0, reviewQuoteFeePhp: 50 })).toBe(50)
	})

	it("returns zero when both sources are empty", () => {
		expect(resolveAppointmentListQuoteTotalPhp({ docsFeePhp: 0, reviewQuoteFeePhp: 0 })).toBe(0)
	})

	it("floors and clamps negative values", () => {
		expect(
			resolveAppointmentListQuoteTotalPhp({ docsFeePhp: 99.9, reviewQuoteFeePhp: 50 })
		).toBe(99)
		expect(
			resolveAppointmentListQuoteTotalPhp({ docsFeePhp: -10, reviewQuoteFeePhp: 50 })
		).toBe(50)
	})
})
