import { ctcDenialReasonSummary } from "./ctc-decision"

jest.mock("@/common/database/database.client", () => ({ db: { select: jest.fn() } }))

describe("ctcDenialReasonSummary (RON-154)", () => {
	it("joins the reason labels, with the free-text Other reason", () => {
		const summary = ctcDenialReasonSummary({
			ctcDenialReasons: ["no_matching_records", "other"],
			ctcDenialOtherReason: "Wrong notary",
		})
		expect(summary).toMatch(/; Other: Wrong notary$/)
		expect(summary?.split("; ")).toHaveLength(2)
	})

	it("is null without valid reasons", () => {
		expect(ctcDenialReasonSummary({ ctcDenialReasons: ["bogus"], ctcDenialOtherReason: null })).toBeNull()
		expect(ctcDenialReasonSummary({ ctcDenialReasons: null, ctcDenialOtherReason: null })).toBeNull()
	})
})