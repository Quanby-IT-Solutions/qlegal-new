import { authorizeVisaSrcCheckout } from "./visa-src-acquirer"

jest.mock("./visa-src.client", () => ({
	visaSrcDevSimulateEnabled: jest.fn(() => true),
}))

describe("authorizeVisaSrcCheckout", () => {
	it("approves sandbox simulate authorizations", async () => {
		const result = await authorizeVisaSrcCheckout({
			intentId: "intent-1",
			amountPhp: 1500,
			currency: "PHP",
			checkoutPayload: { mode: "sandbox_simulate" },
		})
		expect(result.approved).toBe(true)
		expect(result.authorizationCode).toMatch(/^DEV/)
	})
})
