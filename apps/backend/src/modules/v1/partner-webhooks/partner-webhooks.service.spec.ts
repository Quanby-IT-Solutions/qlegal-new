import { createHmac } from "node:crypto"

jest.mock("@/common/database/database.client", () => ({ db: {} }))
jest.mock("@/config/env.config", () => ({ env: {} }))

const { nextBackoffMs, signPartnerWebhookPayload, toPartnerWebhookEvent } =
	require("./partner-webhooks.service") as typeof import("./partner-webhooks.service")

describe("partner webhooks helpers", () => {
	it("maps forwarded socket events to dotted partner events", () => {
		expect(toPartnerWebhookEvent("document-review:updated")).toBe("document-review.updated")
		expect(toPartnerWebhookEvent("appointments:payment-updated")).toBe(
			"appointments.payment-updated"
		)
		expect(toPartnerWebhookEvent("session:chat")).toBeNull()
		expect(toPartnerWebhookEvent("messages:new")).toBeNull()
		expect(toPartnerWebhookEvent("partner:ping")).toBeNull()
	})

	it("signs `<t>.<body>` with HMAC-SHA256 hex", () => {
		const body = JSON.stringify({ id: "d1", event: "partner.ping" })
		const header = signPartnerWebhookPayload("whsec_test", body, 1_700_000_000)
		const expected = createHmac("sha256", "whsec_test").update(`1700000000.${body}`).digest("hex")
		expect(header).toBe(`t=1700000000,v1=${expected}`)
	})

	it("backs off exponentially with a cap", () => {
		expect(nextBackoffMs(1)).toBe(30_000)
		expect(nextBackoffMs(2)).toBe(60_000)
		expect(nextBackoffMs(3)).toBe(120_000)
		expect(nextBackoffMs(30)).toBe(6 * 60 * 60 * 1000)
	})
})
