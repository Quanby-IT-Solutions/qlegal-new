/**
 * TLPE integration coverage — Checkout, Direct Payment, Easy Payment Link.
 * Docs: https://developers.tlpe.io/
 */
import { createTlpeCheckout } from "./tlpe-checkout"
import { createEasyPaymentLink } from "./tlpe-easy-payment-link"
import { buildTlpeCheckoutJwtPayload, buildTlpeDirectJwtPayload } from "./tlpe-payload"
import { resolveTlpeSigningAlgorithm, signTlpeJwt } from "./tlpe-jwt"
import { TlpeService } from "./tlpe.service"

const tlpeRequest = jest.fn()
const fetchMock = jest.fn()

jest.mock("./tlpe.client", () => ({
	tlpeApiBaseUrl: () => "https://test-api.tlpe.io",
	tlpeSecret: () => "test-hmac-secret",
	tlpeRequest: (...args: unknown[]) => tlpeRequest(...args),
	tlpeAuthorizationHeader: () => "auth-token",
	tlpePaymentLinkUrl: () => "https://test-pay.tlpe.io/link/merchant-1",
	tlpeConfigured: () => true,
	tlpeTestMode: () => true,
	tlpeDevTestSimulateEnabled: () => true,
	tlpePaymentLinkConfigured: jest.fn(),
}))

jest.mock("@/config/env.config", () => ({
	env: {
		TLPE_CALLBACK_URL: "https://example.com/appointments",
		TLPE_PAYMENT_OPTION_CODE: "",
		TLPE_PAYMENT_LINK_URL: "",
	},
}))

global.fetch = fetchMock as unknown as typeof fetch

const { tlpePaymentLinkConfigured } = jest.requireMock("./tlpe.client") as {
	tlpePaymentLinkConfigured: jest.Mock
}

const paymentInput = {
	amountPhp: 305,
	transactionId: "intent-test-1",
	description: "Meeting fees",
	customer: { email: "pay@example.com", name: "Pay Client" },
}

describe("Checkout Payment Integration", () => {
	beforeEach(() => {
		tlpeRequest.mockReset()
	})

	it("GET /options then POST /checkout with signed JWT payload", async () => {
		tlpeRequest
			.mockResolvedValueOnce([{ code: "opt-qr", value: "QR Ph" }])
			.mockResolvedValueOnce({
				data: {
					transaction_id: "TRX-CHECKOUT-1",
					status_code: "OK.01.00",
					payment_url: "https://test-pwp.tlpe.io/web/checkout?id=TRX-CHECKOUT-1",
				},
			})

		const result = await createTlpeCheckout(paymentInput)

		expect(tlpeRequest).toHaveBeenNthCalledWith(1, "/options", { method: "GET" })
		expect(tlpeRequest).toHaveBeenNthCalledWith(
			2,
			"/checkout",
			expect.objectContaining({
				method: "POST",
				body: expect.stringContaining('"payload"'),
			})
		)

		const checkoutBody = JSON.parse(tlpeRequest.mock.calls[1]![1].body as string) as { payload: string }
		const [, payloadB64] = checkoutBody.payload.split(".")
		const decoded = JSON.parse(Buffer.from(payloadB64!, "base64url").toString("utf8")) as {
			path: string
			method: string
		}
		expect(decoded.path).toBe("/checkout")
		expect(decoded.method).toBe("POST")

		expect(result.link).toBe("https://test-pwp.tlpe.io/web/checkout?id=TRX-CHECKOUT-1")
		expect(result.tlpeTransactionId).toBe("TRX-CHECKOUT-1")
	})

	it("throws when checkout response omits payment_url", async () => {
		tlpeRequest
			.mockResolvedValueOnce([{ code: "opt-qr", value: "QR Ph" }])
			.mockResolvedValueOnce({
				data: { status_code: "ER.02.30", status_description: "Invalid parameters" },
			})

		await expect(createTlpeCheckout(paymentInput)).rejects.toThrow(/TLPE checkout failed/)
	})

	it("throws when /options returns no brands", async () => {
		tlpeRequest.mockResolvedValueOnce([])
		await expect(createTlpeCheckout(paymentInput)).rejects.toThrow(/no payment options/)
	})
})

describe("Direct Payment Integration", () => {
	it("builds POST /payment JWT envelope for server-to-server flow", () => {
		const envelope = buildTlpeDirectJwtPayload({
			customer: { first_name: "Jane", last_name: "Doe" },
			payment: {
				amount: 100,
				currency: "PHP",
				option: "opt-visa",
				merchant_reference_id: "INV-1",
			},
			credit_card: {
				card_holder_name: "Jane Doe",
				number: "4111111111111111",
				expiration_month: "12",
				expiration_year: "30",
				cvv: "123",
			},
			route: { callback_url: "https://example.com/cb", notify_user: false },
			time_offset: "+08:00",
		})

		expect(envelope.path).toBe("/payment")
		expect(envelope.method).toBe("POST")

		const token = signTlpeJwt(envelope, "test-hmac-secret", {
			algorithm: resolveTlpeSigningAlgorithm("test-hmac-secret", "https://test-api.tlpe.io"),
		})
		expect(token.split(".")).toHaveLength(3)
	})

	it("documents that meeting payments use Checkout, not Direct Payment", () => {
		// Direct Payment is card/server-to-server; qLegal meeting fees use hosted checkout (QR Ph).
		expect(buildTlpeCheckoutJwtPayload({}).path).toBe("/checkout")
		expect(buildTlpeDirectJwtPayload({}).path).toBe("/payment")
	})
})

describe("Easy Payment Link Integration", () => {
	beforeEach(() => {
		fetchMock.mockReset()
	})

	it("POST payment link URL with flat body and key (no Authorization header)", async () => {
		fetchMock.mockResolvedValue({
			ok: true,
			json: async () => ({ link: "https://test-pay.tlpe.io/pay/session-abc" }),
		})

		const result = await createEasyPaymentLink({
			...paymentInput,
			convenienceFixedFeePhp: 20,
		})

		expect(fetchMock).toHaveBeenCalledWith(
			"https://test-pay.tlpe.io/link/merchant-1",
			expect.objectContaining({
				method: "POST",
				headers: { "Content-Type": "application/json" },
			})
		)

		const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string) as Record<string, unknown>
		expect(body.key).toBe("auth-token")
		expect(body).toHaveProperty("customer")
		expect(body).toHaveProperty("payment")
		expect((body.payment as Record<string, unknown>).convenienceFixedFee).toBe("20")
		expect(body).not.toHaveProperty("payload")
		expect(fetchMock.mock.calls[0]![1].headers).not.toHaveProperty("Authorization")

		expect(result.link).toBe("https://test-pay.tlpe.io/pay/session-abc")
	})

	it("throws when EPL response omits link", async () => {
		fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) })
		await expect(createEasyPaymentLink(paymentInput)).rejects.toThrow(/missing link/)
	})
})

describe("TlpeService integration routing", () => {
	const service = new TlpeService()

	beforeEach(() => {
		tlpeRequest.mockReset()
		fetchMock.mockReset()
		tlpePaymentLinkConfigured.mockReset()
	})

	it("uses Easy Payment Link when TLPE_PAYMENT_LINK_URL is configured", async () => {
		tlpePaymentLinkConfigured.mockReturnValue(true)
		fetchMock.mockResolvedValue({
			ok: true,
			json: async () => ({ link: "https://test-pay.tlpe.io/pay/epl-1" }),
		})

		const result = await service.createEasyPaymentLink(paymentInput)
		expect(fetchMock).toHaveBeenCalled()
		expect(tlpeRequest).not.toHaveBeenCalled()
		expect(result.link).toBe("https://test-pay.tlpe.io/pay/epl-1")
	})

	it("falls back to Checkout when TLPE_PAYMENT_LINK_URL is unset", async () => {
		tlpePaymentLinkConfigured.mockReturnValue(false)
		tlpeRequest
			.mockResolvedValueOnce([{ code: "opt-qr", value: "QR Ph" }])
			.mockResolvedValueOnce({
				data: {
					transaction_id: "TRX-2",
					payment_url: "https://test-pwp.tlpe.io/web/checkout?id=TRX-2",
				},
			})

		const result = await service.createEasyPaymentLink(paymentInput)
		expect(tlpeRequest).toHaveBeenCalledWith("/checkout", expect.any(Object))
		expect(result.link).toBe("https://test-pwp.tlpe.io/web/checkout?id=TRX-2")
		expect(result).toHaveProperty("tlpeTransactionId", "TRX-2")
	})
})
