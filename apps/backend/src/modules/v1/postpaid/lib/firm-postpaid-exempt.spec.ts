import {
	isPostpaidBillingExemptFirm,
	parsePostpaidBillingExemptFirmIds,
} from "./firm-postpaid"

jest.mock("@/config/env.config", () => ({
	env: {
		POSTPAID_BILLING_EXEMPT_FIRM_SUB_ORG_IDS: "firm-a, firm-b",
	},
}))

jest.mock("@/common/database/database.client", () => ({ db: {} }))
jest.mock("@/modules/v1/platform-modules/lib/postpaid-billing-module", () => ({
	loadPostpaidDefaultCreditLimitTokens: jest.fn(async () => 1000),
}))

describe("postpaid billing-exempt firm allowlist", () => {
	it("parses comma-separated firm ids", () => {
		expect([...parsePostpaidBillingExemptFirmIds(" a ,b, ,c ")]).toEqual(["a", "b", "c"])
		expect(parsePostpaidBillingExemptFirmIds("").size).toBe(0)
		expect(parsePostpaidBillingExemptFirmIds(null).size).toBe(0)
	})

	it("matches env allowlist for exempt firms", () => {
		expect(isPostpaidBillingExemptFirm("firm-a")).toBe(true)
		expect(isPostpaidBillingExemptFirm("firm-b")).toBe(true)
		expect(isPostpaidBillingExemptFirm("firm-c")).toBe(false)
		expect(isPostpaidBillingExemptFirm("")).toBe(false)
	})
})
