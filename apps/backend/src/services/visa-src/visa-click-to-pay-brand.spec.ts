import {
	isTlpeVisaBrandLabel,
	isVisaClickToPaySelection,
	VISA_CLICK_TO_PAY_CODE,
} from "./visa-click-to-pay-brand"

describe("visa-click-to-pay-brand", () => {
	it("detects click to pay selection by code or label", () => {
		expect(isVisaClickToPaySelection(VISA_CLICK_TO_PAY_CODE)).toBe(true)
		expect(isVisaClickToPaySelection("Visa Click to Pay")).toBe(true)
		expect(isVisaClickToPaySelection("GCash")).toBe(false)
	})

	it("detects TLPE Visa brands", () => {
		expect(isTlpeVisaBrandLabel("Visa")).toBe(true)
		expect(isTlpeVisaBrandLabel("MasterCard")).toBe(false)
	})
})
