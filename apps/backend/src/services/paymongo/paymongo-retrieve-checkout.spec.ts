import { retrievePaymongoCheckoutSession } from "./paymongo-retrieve-checkout"

jest.mock("./paymongo.client", () => ({
	PAYMONGO_REQUEST_TIMEOUT_MS: 5_000,
	paymongoApiBaseUrl: () => "https://api.paymongo.test",
	paymongoAuthorizationHeader: () => "Basic dGVzdA==",
}))

describe("retrievePaymongoCheckoutSession", () => {
	const fetchMock = jest.fn()

	beforeEach(() => {
		fetchMock.mockReset()
		global.fetch = fetchMock as unknown as typeof fetch
	})

	it("returns null for non-checkout ids", async () => {
		await expect(retrievePaymongoCheckoutSession("link_abc")).resolves.toBeNull()
		expect(fetchMock).not.toHaveBeenCalled()
	})

	it("returns paid remote when session has a paid payment", async () => {
		fetchMock.mockResolvedValue({
			ok: true,
			text: async () =>
				JSON.stringify({
					data: {
						id: "cs_abc",
						attributes: {
							status: "active",
							payments: [
								{
									id: "pay_ae8Wpf3cJUqU39fnzYco6GLX",
									attributes: { status: "paid", amount: 10000 },
								},
							],
						},
					},
				}),
		})

		await expect(retrievePaymongoCheckoutSession("cs_abc")).resolves.toEqual({
			checkoutSessionId: "cs_abc",
			paymentId: "pay_ae8Wpf3cJUqU39fnzYco6GLX",
			amountCentavos: 10000,
			paid: true,
		})
	})

	it("returns null when checkout is unpaid", async () => {
		fetchMock.mockResolvedValue({
			ok: true,
			text: async () =>
				JSON.stringify({
					data: {
						id: "cs_open",
						attributes: { status: "active", payments: [] },
					},
				}),
		})

		await expect(retrievePaymongoCheckoutSession("cs_open")).resolves.toBeNull()
	})
})
