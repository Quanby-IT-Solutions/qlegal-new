import {
	isExcludedFromNotarizationLogs,
	normalizeNotarizationLogEmail,
	NOTARIZATION_LOG_EXCLUDED_EMAILS,
} from "./notarization-log-excluded-enps"

describe("notarization-log-excluded-enps", () => {
	it("lists the internal ENP mailboxes that stay out of notarization-log counts", () => {
		expect(NOTARIZATION_LOG_EXCLUDED_EMAILS).toEqual(
			expect.arrayContaining([
				"chanomontesor@gmail.com",
				"genervencentdelute@gmail.com",
				"vega.clarence.09@gmail.com",
			])
		)
	})

	it("normalizes soft-deleted Better Auth mailbox suffixes", () => {
		expect(normalizeNotarizationLogEmail("vega.clarence.09@gmail.com.removed.1790305117994")).toBe(
			"vega.clarence.09@gmail.com"
		)
	})

	it("matches Chano, Gener, and Clarence accounts including removed mailboxes", () => {
		expect(isExcludedFromNotarizationLogs("chanomontesor@gmail.com")).toBe(true)
		expect(isExcludedFromNotarizationLogs("GenerVencentDelute@gmail.com")).toBe(true)
		expect(isExcludedFromNotarizationLogs("vega.clarence.09@gmail.com.removed.1790305117994")).toBe(
			true
		)
		expect(isExcludedFromNotarizationLogs("regular.enp@example.com")).toBe(false)
		expect(isExcludedFromNotarizationLogs(null)).toBe(false)
	})
})
