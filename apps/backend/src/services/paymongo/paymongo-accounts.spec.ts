import {
	createPaymongoWebhook,
	findPaymongoChildAccount,
	isPaymongoChildAccountId,
	listAllActivatedPaymongoChildAccounts,
	PaymongoApiError,
} from "./paymongo-accounts"
import { createPaymongoCheckoutSession } from "./paymongo-checkout-session"
import { retrievePaymongoCheckoutSession } from "./paymongo-retrieve-checkout"
import { verifyPaymongoWebhookSignature } from "./paymongo-webhook"
import { createHmac } from "node:crypto"

jest.mock("./paymongo.client", () => ({
	PAYMONGO_REQUEST_TIMEOUT_MS: 5_000,
	paymongoApiBaseUrl: () => "https://api.paymongo.test",
	paymongoAuthorizationHeader: () => "Basic dGVzdA==",
	paymongoWebhookSecret: () => "whsec_parent",
}))

const fetchMock = jest.fn()

function jsonResponse(body: unknown, status = 200) {
	return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) }
}

beforeEach(() => {
	fetchMock.mockReset()
	global.fetch = fetchMock as unknown as typeof fetch
})

describe("child account id", () => {
	it("accepts org_ ids only", () => {
		expect(isPaymongoChildAccountId("org_3607a3a03e185740e4c706cc")).toBe(true)
		expect(isPaymongoChildAccountId("acct_123456")).toBe(false)
		expect(isPaymongoChildAccountId("org_")).toBe(false)
	})
})

describe("findPaymongoChildAccount", () => {
	it("requires an exact id match that is activated", async () => {
		fetchMock.mockResolvedValue(
			jsonResponse({
				data: [
					{ id: "org_other000000", attributes: { trade_name: "Other", activation_status: "activated" } },
					{
						id: "org_3607a3a03e185740e4c706cc",
						type: "merchant",
						attributes: { trade_name: "RECOSOSA LAW FIRM", activation_status: "activated" },
					},
				],
			})
		)
		await expect(findPaymongoChildAccount("org_3607a3a03e185740e4c706cc")).resolves.toEqual({
			ok: true,
			account: {
				id: "org_3607a3a03e185740e4c706cc",
				tradeName: "RECOSOSA LAW FIRM",
				activationStatus: "activated",
				type: "merchant",
			},
		})
		const url = String(fetchMock.mock.calls[0][0])
		expect(url).toContain("/v1/merchants/child_accounts?")
		expect(url).toContain("search_term=org_3607a3a03e185740e4c706cc")
	})

	it("reports not_found when only partial matches come back", async () => {
		fetchMock.mockResolvedValue(
			jsonResponse({ data: [{ id: "org_3607a3a03e185740e4c706cd", attributes: { activation_status: "activated" } }] })
		)
		await expect(findPaymongoChildAccount("org_3607a3a03e185740e4c706cc")).resolves.toEqual({
			ok: false,
			reason: "not_found",
			account: null,
		})
	})

	it("reports not_activated for pending children", async () => {
		fetchMock.mockResolvedValue(
			jsonResponse({
				data: [{ id: "org_pending00001", attributes: { business: { trade_name: "Pending Co" }, activation_status: "pending" } }],
			})
		)
		const res = await findPaymongoChildAccount("org_pending00001")
		expect(res.ok).toBe(false)
		if (!res.ok) {
			expect(res.reason).toBe("not_activated")
			expect(res.account?.tradeName).toBe("Pending Co")
		}
	})
})

describe("listAllActivatedPaymongoChildAccounts", () => {
	it("pages until a short page and drops non-activated rows", async () => {
		const full = Array.from({ length: 100 }, (_, i) => ({
			id: `org_page1_${String(i).padStart(4, "0")}`,
			attributes: { activation_status: "activated" },
		}))
		fetchMock
			.mockResolvedValueOnce(jsonResponse({ data: full }))
			.mockResolvedValueOnce(
				jsonResponse({
					data: [
						{ id: "org_last000001", attributes: { activation_status: "activated" } },
						{ id: "org_declined01", attributes: { activation_status: "declined" } },
					],
				})
			)
		const all = await listAllActivatedPaymongoChildAccounts()
		expect(all).toHaveLength(101)
		expect(fetchMock).toHaveBeenCalledTimes(2)
		expect(String(fetchMock.mock.calls[0][0])).toContain("status=activated")
		expect(String(fetchMock.mock.calls[1][0])).toContain("page=2")
	})
})

describe("Account-ID header", () => {
	const checkoutInput = {
		amountPhp: 500,
		description: "Quote",
		successUrl: "https://app.test/ok",
		cancelUrl: "https://app.test/cancel",
		paymentIntentId: "pi_1",
	}
	const checkoutOk = jsonResponse({
		data: { id: "cs_1", attributes: { checkout_url: "https://checkout.paymongo.test/cs_1" } },
	})

	it("sends Account-ID and qrph only for a linked child", async () => {
		fetchMock.mockResolvedValue(checkoutOk)
		await createPaymongoCheckoutSession({
			...checkoutInput,
			paymentMethodTypes: ["qrph"],
			childAccountId: "org_child000001",
		})
		const init = fetchMock.mock.calls[0][1] as { headers: Record<string, string>; body: string }
		expect(init.headers["Account-ID"]).toBe("org_child000001")
		expect(JSON.parse(init.body).data.attributes.payment_method_types).toEqual(["qrph"])
	})

	it("does not send Account-ID for the platform account", async () => {
		fetchMock.mockResolvedValue(checkoutOk)
		await createPaymongoCheckoutSession(checkoutInput)
		const init = fetchMock.mock.calls[0][1] as { headers: Record<string, string>; body: string }
		expect(init.headers["Account-ID"]).toBeUndefined()
		expect(JSON.parse(init.body).data.attributes.payment_method_types).toEqual(["card", "qrph"])
	})

	it("flags a rejected child account (authorization off)", async () => {
		fetchMock.mockResolvedValue(
			jsonResponse({ errors: [{ detail: "You are not authorized to access this account." }] }, 403)
		)
		const err = await createPaymongoCheckoutSession({
			...checkoutInput,
			childAccountId: "org_child000001",
		}).catch(e => e)
		expect(err).toBeInstanceOf(PaymongoApiError)
		expect((err as PaymongoApiError).childAccountRejected).toBe(true)
	})

	it("does not flag ordinary errors as child rejections", async () => {
		fetchMock.mockResolvedValue(jsonResponse({ errors: [{ detail: "amount is invalid" }] }, 400))
		const err = await createPaymongoCheckoutSession({
			...checkoutInput,
			childAccountId: "org_child000001",
		}).catch(e => e)
		expect((err as PaymongoApiError).childAccountRejected).toBe(false)
	})

	it("retrieves a child checkout with the same Account-ID", async () => {
		fetchMock.mockResolvedValue(
			jsonResponse({
				data: {
					id: "cs_abc",
					attributes: { payments: [{ id: "pay_1", attributes: { status: "paid", amount: 100 } }] },
				},
			})
		)
		await retrievePaymongoCheckoutSession("cs_abc", "org_child000001")
		const init = fetchMock.mock.calls[0][1] as { headers: Record<string, string> }
		expect(init.headers["Account-ID"]).toBe("org_child000001")
	})

	it("creates a webhook on the child with Account-ID", async () => {
		fetchMock.mockResolvedValue(
			jsonResponse({
				data: {
					id: "hook_1",
					attributes: { url: "https://api.test/hook", events: ["payment.paid"], secret_key: "whsk_child" },
				},
			})
		)
		const hook = await createPaymongoWebhook("org_child000001", {
			url: "https://api.test/hook",
			events: ["payment.paid"],
		})
		expect(hook).toMatchObject({ id: "hook_1", secretKey: "whsk_child" })
		const init = fetchMock.mock.calls[0][1] as { headers: Record<string, string>; method: string }
		expect(init.method).toBe("POST")
		expect(init.headers["Account-ID"]).toBe("org_child000001")
	})
})

describe("webhook signature with child secrets", () => {
	function signed(secret: string, body: string) {
		const t = "1700000000"
		const sig = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")
		return { "paymongo-signature": `t=${t},te=,li=${sig}` }
	}

	it("accepts the parent secret and a child secret", () => {
		const body = Buffer.from('{"ok":true}')
		expect(verifyPaymongoWebhookSignature(signed("whsec_parent", body.toString()), body)).toBe(true)
		expect(
			verifyPaymongoWebhookSignature(signed("whsk_child", body.toString()), body, ["whsk_child"])
		).toBe(true)
	})

	it("rejects unknown secrets and tampered bodies", () => {
		const body = Buffer.from('{"ok":true}')
		expect(
			verifyPaymongoWebhookSignature(signed("whsk_unknown", body.toString()), body, ["whsk_child"])
		).toBe(false)
		expect(
			verifyPaymongoWebhookSignature(signed("whsk_child", body.toString()), Buffer.from("{}"), [
				"whsk_child",
			])
		).toBe(false)
	})
})
