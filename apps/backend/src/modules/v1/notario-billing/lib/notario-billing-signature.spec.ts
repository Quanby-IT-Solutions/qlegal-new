import {
	signNotarioBillingPayload,
	verifyNotarioBillingSignature,
} from "./notario-billing-signature"

const SECRET = "test-notario-billing-secret"

describe("verifyNotarioBillingSignature", () => {
	it("accepts a matching t=,v1= signature within the skew window", () => {
		const body = Buffer.from('{"event_id":"evt_1","event":"invoice.issued"}', "utf8")
		const now = 1_700_000_000
		const header = signNotarioBillingPayload(SECRET, body.toString("utf8"), now)
		expect(verifyNotarioBillingSignature(SECRET, body, header, now)).toBe(true)
	})

	it("rejects wrong secret, tampered body, bad format, and expired timestamps", () => {
		const body = Buffer.from('{"event_id":"evt_1"}', "utf8")
		const now = 1_700_000_000
		const header = signNotarioBillingPayload(SECRET, body.toString("utf8"), now)

		expect(verifyNotarioBillingSignature("other", body, header, now)).toBe(false)
		expect(
			verifyNotarioBillingSignature(
				SECRET,
				Buffer.from('{"event_id":"evt_2"}', "utf8"),
				header,
				now
			)
		).toBe(false)
		expect(verifyNotarioBillingSignature(SECRET, body, "not-a-sig", now)).toBe(false)
		expect(verifyNotarioBillingSignature(SECRET, body, header, now + 6 * 60)).toBe(false)
	})
})
