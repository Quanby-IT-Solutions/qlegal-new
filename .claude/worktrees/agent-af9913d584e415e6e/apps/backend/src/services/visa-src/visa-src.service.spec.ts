import { VisaSrcService } from "./visa-src.service"

jest.mock("./visa-src-checkout", () => ({}))
jest.mock("./visa-src-validation", () => ({}))
jest.mock("./visa-src-payload", () => ({}))
jest.mock("./visa-src-profile", () => ({}))
jest.mock("./visa-src-identity", () => ({}))
jest.mock("./visa-src-confirm", () => ({}))
jest.mock("./visa-src-acquirer", () => ({}))
jest.mock("./visa-src-enroll", () => ({}))
jest.mock("./visa-src.client", () => ({
	visaSrcEnabled: jest.fn(() => true),
	visaSrcConfigured: jest.fn(() => false),
	visaSrcDevSimulateEnabled: jest.fn(() => true),
	visaSrcClientId: jest.fn(() => "client"),
	visaSrcDpaId: jest.fn(() => "dpa"),
}))

describe("VisaSrcService brand helpers", () => {
	const service = new VisaSrcService()

	it("removes TLPE Visa and appends Click to Pay", () => {
		const merged = service.appendClickToPayBrand([
			{
				code: "opt-visa",
				label: "Visa",
				checkoutProcess: "card_checkout",
				processSummary: "x",
				clientSteps: [],
			},
			{
				code: "opt-gcash",
				label: "GCash",
				checkoutProcess: "ewallet_redirect",
				processSummary: "x",
				clientSteps: [],
			},
		])

		expect(merged.map(brand => brand.label)).toEqual(["GCash", "Visa Click to Pay"])
		expect(merged.some(brand => brand.checkoutProcess === "visa_click_to_pay")).toBe(true)
	})
})
